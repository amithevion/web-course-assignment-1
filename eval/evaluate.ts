import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { AnalyzerName, ANALYZERS, ReviewAnalyzer } from '../src/contracts/analysis';
import { loadDataset } from './dataset';
import { checkGate, loadThresholds, Thresholds } from './gate';
import { parseOptions } from './options';
import { formatTable, Scorer, summarize, Summary } from './report';
import { advice, Clock, ModelInfo, runMissing, VersionRuns } from './runner';
import { writeJson } from './store';
import { LabelledReview } from './types';

const HEBREW_LETTER = /[\u05D0-\u05EA]/;

export interface EvalDeps {
  createAnalyzer(name: AnalyzerName): ReviewAnalyzer;
  score: Scorer;
  /** Asked only when a version uses a model. */
  describeModel(): Promise<ModelInfo>;
  clock: Clock;
  /** The folder with `dataset/`, `results/` and `thresholds.json`. */
  folder: string;
  log(line: string): void;
}

interface Scored extends VersionRuns {
  all?: Summary;
  hebrew?: Summary;
}

function gitCommit(): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: __dirname,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

// Nothing here names a user, a computer or a folder.
const computer = () => ({
  cpu: cpus()[0]?.model.trim() ?? 'unknown',
  cores: cpus().length,
  memoryGb: Math.round(totalmem() / 2 ** 30),
  platform: `${platform()} ${release()} ${arch()}`,
  node: process.version,
});

const distinct = <T>(values: (T | null)[]) => [...new Set(values.filter((one) => one !== null))];

function resultFile(
  dataset: string,
  datasetHash: string,
  cases: LabelledReview[],
  limit: number | null,
  llm: ModelInfo | null,
  versions: Scored[],
) {
  // In the order in which they ran.
  const lines = versions
    .flatMap((version) => version.runs)
    .sort((a, b) => a.at.localeCompare(b.at));
  return {
    dataset,
    datasetHash,
    cases: cases.length,
    limit,
    firstRunAt: lines[0]?.at,
    lastRunAt: lines.at(-1)?.at,
    model: llm?.model ?? null,
    modelDigest: llm?.digest ?? null,
    ollamaVersions: distinct(lines.map((line) => line.serverVersion)),
    llmTimeoutsMs: distinct(lines.map((line) => line.timeoutMs)),
    // More than one when a resumed evaluation was started on other code.
    gitCommits: distinct(lines.map((line) => line.commit)),
    computer: computer(),
    counts: {
      spoilers: cases.filter(({ expected }) => expected.hasSpoiler).length,
      mismatches: cases.filter(({ expected }) => expected.ratingMismatch).length,
      hebrew: cases.filter(({ text }) => HEBREW_LETTER.test(text)).length,
    },
    versions: Object.fromEntries(
      versions.map(({ name, promptVersion, callSettings, passes, runs, all, hebrew }) => [
        name,
        { promptVersion, callSettings, passes, ...all, hebrew, runs: runs.map(({ run }) => run) },
      ]),
    ),
  };
}

/** Gives every version its metrics, over all cases and over the Hebrew ones. */
function addMetrics(score: Scorer, cases: LabelledReview[], versions: Scored[]): void {
  const hebrew = cases.filter(({ text }) => HEBREW_LETTER.test(text));
  const ids = new Set(hebrew.map(({ id }) => id));
  for (const version of versions) {
    const runs = version.runs.map(({ run }) => run);
    version.all = summarize(score, cases, runs, version.passes);
    if (hebrew.length === 0) continue;
    const theirs = runs.filter(({ caseId }) => ids.has(caseId));
    version.hebrew = summarize(score, hebrew, theirs, version.passes);
  }
}

function gate(log: EvalDeps['log'], thresholds: Thresholds, versions: Scored[]): number {
  const ran = versions.map(({ name, all }) => ({ name, metrics: all!.metrics }));
  const { checked, failures, unchecked } = checkGate(thresholds, ran);
  for (const name of unchecked) log(`The gate has no threshold for ${name}.`);
  for (const failure of failures) log(`Gate failed: ${failure}.`);
  if (failures.length > 0) return 1;
  if (checked > 0) log(`Gate passed: ${checked} thresholds.`);
  return 0;
}

/** Only all versions on all cases write `<dataset>.json`, the file that is committed. */
function resultName(dataset: string, names: AnalyzerName[], limit: number | null): string {
  const ran = ANALYZERS.filter((name) => names.includes(name));
  const only = ran.length < ANALYZERS.length ? `-only-${ran.join('-')}` : '';
  return `${dataset}${only}${limit === null ? '' : `-limit${limit}`}.json`;
}

async function run(args: string[], deps: EvalDeps, runsFileOf: (file: string) => void) {
  const { log, folder } = deps;
  const { dataset, versions: names, limit } = parseOptions(args);
  const loaded = loadDataset(join(folder, 'dataset', `${dataset}.json`));
  const cases = loaded.cases.slice(0, limit ?? undefined);
  // Read before the runs, so that a typo does not show only after hours.
  const thresholdsFile = join(folder, 'thresholds.json');
  const thresholds = limit === null ? loadThresholds(thresholdsFile) : null;

  const analyzers = names.map((name) => deps.createAnalyzer(name));
  let llm: ModelInfo | null = null;
  if (names.some((name) => name !== 'rules')) {
    llm = await deps.describeModel().catch((error: Error) => {
      throw new Error(`Stopped: ${error.message}\n${advice('<model>')}`);
    });
  }

  const file = join(folder, 'results', `${dataset}.runs.jsonl`);
  runsFileOf(file);
  log(`${dataset}: ${cases.length} cases${llm ? `, model ${llm.model}` : ''}.`);
  const versions: Scored[] = await runMissing({
    cases,
    analyzers,
    llm,
    file,
    commit: gitCommit(),
    clock: deps.clock,
    log,
  });

  let problem: string | null = null;
  try {
    addMetrics(deps.score, cases, versions);
  } catch (error) {
    problem = (error as Error).message;
  }
  const results = join(folder, 'results', resultName(dataset, names, limit));
  writeJson(results, resultFile(dataset, loaded.hash, cases, limit, llm, versions));

  const down = versions
    .flatMap((version) => version.runs)
    .filter(({ run }) => run.error === 'unavailable').length;
  if (down > 0) {
    log(
      `${down} ${down === 1 ? 'run' : 'runs'} failed as unavailable. Run the same command again to redo only those.`,
    );
  }
  if (problem !== null) {
    log(`The metrics are not computed: ${problem}`);
    log(`The runs are saved, also in ${results}. Run the same command again once score works.`);
    return 1;
  }

  const rows = versions.flatMap(({ name, all, hebrew }) => [
    { name, summary: all! },
    ...(hebrew ? [{ name: `${name} Hebrew`, summary: hebrew }] : []),
  ]);
  log(`\n${formatTable(rows)}\n`);
  const count = (test: (review: LabelledReview) => boolean) => cases.filter(test).length;
  log(
    `Positive cases: ${count((one) => one.expected.hasSpoiler)} spoilers and ${count((one) => one.expected.ratingMismatch)} mismatches in ${cases.length} cases.`,
  );
  log(`Results: ${results}`);

  if (limit !== null) log('The gate is skipped with --limit.');
  else if (!thresholds) log(`No ${thresholdsFile}, so there is no gate.`);
  else return gate(log, thresholds, versions);
  return 0;
}

/** Runs the evaluation and gives the exit code; every problem ends as a message. */
export async function evaluate(args: string[], deps: EvalDeps): Promise<number> {
  let runsFile = '';
  try {
    return await run(args, deps, (file) => (runsFile = file));
  } catch (error) {
    deps.log((error as Error).message);
    if (existsSync(runsFile)) deps.log(`The finished runs are kept in ${runsFile}.`);
    return 1;
  }
}

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { AnalyzerName, Findings } from '../src/contracts/analysis';
import { describeLlm, llmBaseUrl } from '../src/llm';
import { loadDataset } from './dataset';
import { createJudge, Judge, QUESTION, STEPS } from './judge';
import { writeJson } from './store';
import { LabelledReview } from './types';

// Another family than the llama that writes the reasons: a model favours its own answers.
const DEFAULT_JUDGE = 'gemma3:4b';
const USAGE = 'Usage: npm run eval:reasons -- --dataset dev|test';

export interface ReasonsDeps {
  /** The folder with `dataset/` and `results/`. */
  folder: string;
  log(line: string): void;
}

/** What is read from `<dataset>.json`, which `npm run eval` writes. */
interface Results {
  datasetHash: string;
  model: string | null;
  versions: Record<
    string,
    { runs: { caseId: string; result: { findings: Pick<Findings, 'spoiler'> } | null }[] }
  >;
}

/** A reason of a spoiler for one review, and the versions that gave it. */
interface Pair {
  caseId: string;
  review: string;
  reason: string;
  versions: AnalyzerName[];
}

interface SavedVerdict {
  caseId: string;
  spoilerReason: string;
  versions: AnalyzerName[];
  judgeModel: string;
  pass: boolean;
  judgeReason: string;
  /** Of the review, the reason, the judge and the question: a verdict is reused only for these. */
  hash: string;
}

/** What a person fills: no version and no verdict, so that neither sways the answer. */
const formSchema = z.object({
  entries: z.array(
    z.object({
      caseId: z.string(),
      review: z.string(),
      reason: z.string(),
      supported: z.boolean().nullable(),
    }),
  ),
});
type Entry = z.infer<typeof formSchema>['entries'][number];

// Notepad on Windows may put a byte order mark first.
const readJson = (file: string) =>
  JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as unknown;

/** "llama3.1:8b", "llama3:8b" and "hf.co/x/Llama-3.2-GGUF" are all "llama". */
const family = (model: string) =>
  /^[a-z]*/.exec(model.split('/').at(-1)!.split(':')[0]!.toLowerCase())![0];

const keyOf = (review: string, reason: string) => JSON.stringify([review, reason]);

const hashOf = ({ review, reason }: Pair, judgeModel: string) =>
  createHash('sha256')
    .update(JSON.stringify([review, reason, judgeModel, STEPS]))
    .digest('hex');

function datasetOf(args: string[]) {
  // Without the `--` npm takes the option itself, and the dev set would be judged instead.
  if (process.env.npm_config_dataset) {
    throw new Error(
      `npm took the option for itself. In PowerShell, quote the two dashes.\n${USAGE}`,
    );
  }
  const { values } = parseArgs({ args, options: { dataset: { type: 'string', default: 'dev' } } });
  if (values.dataset !== 'dev' && values.dataset !== 'test') {
    throw new Error(`--dataset must be dev or test, not "${values.dataset}".\n${USAGE}`);
  }
  return values.dataset;
}

/** Each distinct reason that a version with a model gave for calling a review a spoiler. */
function spoilerReasons(results: Results, cases: LabelledReview[]): Pair[] {
  const texts = new Map(cases.map(({ id, text }) => [id, text]));
  const pairs = new Map<string, Pair>();
  for (const [name, { runs }] of Object.entries(results.versions)) {
    if (name === 'rules') continue;
    for (const { caseId, result } of runs) {
      const review = texts.get(caseId);
      if (review === undefined || !result?.findings.spoiler.hasSpoiler) continue;
      const { reason } = result.findings.spoiler;
      const key = keyOf(review, reason);
      const pair = pairs.get(key) ?? { caseId, review, reason, versions: [] };
      if (!pair.versions.includes(name as AnalyzerName)) pair.versions.push(name as AnalyzerName);
      pairs.set(key, pair);
    }
  }
  // In an order that does not tell which version gave what.
  return [...pairs.values()].sort(byCaseAndReason);
}

const byCaseAndReason = (a: Omit<Entry, 'supported'>, b: Omit<Entry, 'supported'>) =>
  a.caseId.localeCompare(b.caseId) || a.reason.localeCompare(b.reason);

/**
 * Writes the form with the reasons of now. Answered entries stay, also when no version gives the
 * reason any more. Gives the answers.
 */
function writeForm(file: string, pairs: Pair[]): Map<string, boolean | null> {
  let saved: Entry[] = [];
  if (existsSync(file)) {
    try {
      saved = formSchema.parse(readJson(file)).entries;
    } catch (error) {
      const problem =
        error instanceof z.ZodError ? z.prettifyError(error) : (error as Error).message;
      // Nothing is written: the answers of a person must not be lost.
      throw new Error(`${file} is not valid:\n${problem}`, { cause: error });
    }
  }
  const entries = new Map(
    saved
      .filter(({ supported }) => supported !== null)
      .map((entry) => [keyOf(entry.review, entry.reason), entry]),
  );
  for (const { caseId, review, reason } of pairs) {
    const key = keyOf(review, reason);
    if (!entries.has(key)) entries.set(key, { caseId, review, reason, supported: null });
  }
  writeJson(file, {
    question: `${QUESTION} Set "supported" to true or false.`,
    entries: [...entries.values()].sort(byCaseAndReason),
  });
  return new Map([...entries].map(([key, { supported }]) => [key, supported]));
}

/** Why the judge cannot be asked, or null when Ollama answers and has the model. */
async function judgeProblem(model: string): Promise<string | null> {
  try {
    const { digest } = await describeLlm(model);
    return digest === null ? `Ollama has no model ${model}.` : null;
  } catch (error) {
    return (error as Error).message;
  }
}

const stopped = (problem: string, model: string) =>
  new Error(
    `Stopped: ${problem}\nCheck that Ollama runs (\`ollama serve\` or the Ollama app) and that the judge is there (\`ollama pull ${model}\`). Then run the same command again: the saved verdicts are kept.`,
  );

/** What went wrong in one call, on one line. */
function whyNot(error: unknown): string {
  const { name, message, cause } = error as Error & { cause?: { code?: string } };
  // The answer was not the JSON that was asked for.
  if (name === 'SyntaxError' || name === 'ZodError' || message.includes('valid JSON')) {
    return 'the answer of the judge is not valid';
  }
  return cause?.code ? `${message} (${cause.code})` : message;
}

/** Asks for the verdicts that are not saved yet, and saves each one as it ends. */
async function judgeMissing(
  missing: Pair[],
  model: string,
  save: (pair: Pair, verdict: Awaited<ReturnType<Judge>>) => void,
  log: ReasonsDeps['log'],
): Promise<void> {
  const problem = await judgeProblem(model);
  if (problem !== null) throw stopped(problem, model);
  const judge = await createJudge(model, llmBaseUrl());
  for (const [at, pair] of missing.entries()) {
    const label = `${at + 1} of ${missing.length}, ${pair.caseId}`;
    const start = performance.now();
    try {
      save(pair, await judge(pair.review, pair.reason));
      log(`${label}: judged in ${((performance.now() - start) / 1000).toFixed(1)} s`);
    } catch (error) {
      const down = await judgeProblem(model);
      if (down !== null) throw stopped(down, model);
      log(`${label}: not judged, ${whyNot(error)}. The same command asks again.`);
    }
  }
}

function report(
  log: ReasonsDeps['log'],
  pairs: Pair[],
  verdictOf: (pair: Pair) => SavedVerdict | undefined,
  answers: Map<string, boolean | null>,
  formFile: string,
): void {
  for (const version of [...new Set(pairs.flatMap((pair) => pair.versions))].sort()) {
    const theirs = pairs.filter((pair) => pair.versions.includes(version));
    const judged = theirs.flatMap((pair) => verdictOf(pair) ?? []);
    const passed = judged.filter(({ pass }) => pass).length;
    const share = judged.length > 0 ? ` (${Math.round((100 * passed) / judged.length)}%)` : '';
    const left = theirs.length - judged.length;
    log(
      `${version}: ${passed} of ${judged.length} supported${share}${left > 0 ? `, ${left} not judged` : ''}`,
    );
  }

  const both = pairs.flatMap((pair) => {
    const person = answers.get(keyOf(pair.review, pair.reason));
    const judge = verdictOf(pair)?.pass;
    return typeof person === 'boolean' && judge !== undefined ? [{ person, judge }] : [];
  });
  if (both.length === 0) {
    log(
      `The form is still empty for these reasons: set "supported" in ${formFile} to true or false, then run the command again.`,
    );
  } else {
    const count = (person: boolean, judge: boolean) =>
      both.filter((one) => one.person === person && one.judge === judge).length;
    log(
      `Judge and person on the ${both.length} reasons that a person answered: ${count(true, true) + count(false, false)} agree, ${count(true, false)} judge too strict, ${count(false, true)} judge too lenient.`,
    );
  }
  log('Few cases say little: one reason can move a share by many points.');
}

async function run(args: string[], { folder, log }: ReasonsDeps): Promise<void> {
  const dataset = datasetOf(args);
  const file = (name: string) => join(folder, 'results', `${dataset}${name}.json`);
  if (!existsSync(file(''))) {
    throw new Error(
      `${file('')} does not exist. Run \`npm run eval -- --dataset ${dataset}\` first.`,
    );
  }
  const results = readJson(file('')) as Results;
  const loaded = loadDataset(join(folder, 'dataset', `${dataset}.json`));

  const model = process.env.JUDGE_MODEL?.trim() || DEFAULT_JUDGE;
  if (results.model !== null && family(model) === family(results.model)) {
    throw new Error(
      `The judge ${model} is of the same family as ${results.model}, which gave the reasons. Set JUDGE_MODEL to a model of another family.`,
    );
  }
  if (loaded.hash !== results.datasetHash) {
    log(
      `The dataset changed after ${file('')} was written. If the text of a review changed, run \`npm run eval -- --dataset ${dataset}\` first.`,
    );
  }

  const pairs = spoilerReasons(results, loaded.cases);
  if (pairs.length === 0) {
    log('No version with a model called a review a spoiler: there is nothing to check.');
    return;
  }
  const answers = writeForm(file('.reasons'), pairs);

  const verdictsFile = file('.judge');
  const saved = existsSync(verdictsFile) ? (readJson(verdictsFile) as SavedVerdict[]) : [];
  const verdicts = new Map(saved.map((verdict) => [verdict.hash, verdict]));
  const verdictOf = (pair: Pair) => verdicts.get(hashOf(pair, model));
  const write = () => writeJson(verdictsFile, [...verdicts.values()]);

  // Other versions may give a saved reason now.
  for (const pair of pairs) {
    const verdict = verdictOf(pair);
    if (verdict) verdict.versions = pair.versions;
  }
  if (verdicts.size > 0) write();

  const missing = pairs.filter((pair) => !verdictOf(pair));
  log(
    `${dataset}: ${pairs.length} reasons to check, ${pairs.length - missing.length} judged before, judge ${model}.`,
  );
  if (missing.length > 0) {
    const save = (pair: Pair, { pass, reason }: Awaited<ReturnType<Judge>>) => {
      const hash = hashOf(pair, model);
      verdicts.set(hash, {
        caseId: pair.caseId,
        spoilerReason: pair.reason,
        versions: pair.versions,
        judgeModel: model,
        pass,
        judgeReason: reason,
        hash,
      });
      write();
    };
    await judgeMissing(missing, model, save, log);
  }
  report(log, pairs, verdictOf, answers, file('.reasons'));
}

/** Judges the saved spoiler reasons and gives the exit code; every problem ends as a message. */
export async function judgeReasons(args: string[], deps: ReasonsDeps): Promise<number> {
  try {
    await run(args, deps);
    return 0;
  } catch (error) {
    deps.log((error as Error).message);
    return 1;
  }
}

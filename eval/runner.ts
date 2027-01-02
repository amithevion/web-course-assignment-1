import { createHash } from 'node:crypto';
import { callSettingsOf, promptVersionOf } from '../src/analyzers/llm_analyzer';
import { AnalyzerError, AnalyzerName, ReviewAnalyzer } from '../src/contracts/analysis';
import { appendRun, Identity, readRuns, SavedRun } from './store';
import { CaseRun, LabelledReview } from './types';

const MODEL_PASSES = 3;
const DOWN_IN_A_ROW = 3;
// Not a review: a review that the model is too slow for must not block the start.
export const WARM_UP_TEXT = 'The film was good.';

export interface ModelInfo {
  model: string;
  digest: string | null;
  serverVersion: string;
  /** The time limit of one call. */
  timeoutMs: number;
}

export interface Clock {
  /** Milliseconds, for the latencies. */
  now(): number;
  date(): Date;
}

export interface RunInput {
  cases: LabelledReview[];
  analyzers: ReviewAnalyzer[];
  /** null when no version uses a model. */
  llm: ModelInfo | null;
  /** The file of saved runs. */
  file: string;
  commit: string | null;
  clock: Clock;
  log(line: string): void;
}

export interface VersionRuns {
  name: AnalyzerName;
  promptVersion: string | null;
  callSettings: string | null;
  passes: number;
  /** In the order of the passes and the cases. */
  runs: SavedRun[];
}

/** What to do about a model that does not answer. */
export const advice = (model: string) =>
  `Check that Ollama runs (\`ollama serve\` or the Ollama app) and that the model is there (\`ollama pull ${model}\`). On a slow computer, LLM_TIMEOUT_MS may be too short. Then run the same command again: it goes on from the saved runs.`;

const slotOf = (repeat: number, caseId: string) => `${repeat} ${caseId}`;
const hashText = (text: string) => createHash('sha256').update(text).digest('hex');

function prepare(input: RunInput, analyzer: ReviewAnalyzer, saved: SavedRun[]) {
  const { name } = analyzer;
  const usesModel = name !== 'rules';
  const passes = usesModel ? MODEL_PASSES : 1;
  const identity: Identity = {
    version: name,
    promptVersion: promptVersionOf(analyzer),
    callSettings: callSettingsOf(analyzer),
    model: usesModel ? (input.llm?.model ?? null) : null,
    digest: usesModel ? (input.llm?.digest ?? null) : null,
  };
  const slots = Array.from({ length: passes }, (_, at) => at + 1).flatMap((repeat) =>
    input.cases.map((review) => ({
      repeat,
      review,
      textHash: hashText(review.text),
      key: slotOf(repeat, review.id),
    })),
  );
  const textHashes = new Map(slots.map(({ review, textHash }) => [review.id, textHash]));
  const same = saved.filter(
    (line) =>
      line.textHash === textHashes.get(line.run.caseId) &&
      (Object.keys(identity) as (keyof Identity)[]).every((key) => line[key] === identity[key]),
  );
  const keyOf = ({ run }: SavedRun) => slotOf(run.repeat, run.caseId);
  // The rules are free to run, and they have no prompt version that would show a change of code.
  const done = new Map(
    same
      .filter((line) => usesModel && line.run.error !== 'unavailable')
      .map((line) => [keyOf(line), line]),
  );
  const failedBefore = new Set(same.filter((line) => line.run.error === 'unavailable').map(keyOf));
  const missing = slots.filter(({ key }) => !done.has(key));
  return { analyzer, identity, passes, slots, done, failedBefore, missing };
}

/**
 * Runs what is not saved yet, and saves each run as it ends. Throws when the model does not
 * answer; whatever ran before is then in the file.
 */
export async function runMissing(input: RunInput): Promise<VersionRuns[]> {
  const { clock, log, file, llm } = input;
  const saved = readRuns(file);
  const versions = input.analyzers.map((analyzer) => prepare(input, analyzer, saved));
  let left = 0;
  for (const { identity, slots, missing } of versions) {
    left += missing.length;
    const { version } = identity;
    const before = slots.length - missing.length;
    if (before > 0) log(`${version}: ${before} of ${slots.length} runs saved before.`);
    else if (version !== 'rules' && saved.some((line) => line.version === version)) {
      log(`${version}: no saved run fits these settings and reviews, so it starts afresh.`);
    }
  }

  for (const { analyzer, identity, passes, done, failedBefore, missing } of versions) {
    if (missing.length === 0) continue;
    const { name } = analyzer;
    const stop = (what: string, why: string) =>
      new Error(`Stopped: ${name} got no answer ${what}: ${why}\n${advice(llm?.model ?? '')}`);

    log(`${name}: warm-up call, not timed.`);
    try {
      await analyzer.analyze(WARM_UP_TEXT);
    } catch (error) {
      if (!(error instanceof AnalyzerError)) throw error;
      if (error.code === 'unavailable') throw stop('to the warm-up call', error.message);
    }

    let downInARow = 0;
    for (const { repeat, review, textHash, key } of missing) {
      const start = clock.now();
      let result: CaseRun['result'] = null;
      let failure: AnalyzerError | null = null;
      try {
        result = await analyzer.analyze(review.text);
      } catch (error) {
        if (!(error instanceof AnalyzerError)) throw error;
        failure = error;
      }
      const latencyMs = Math.round(clock.now() - start);
      const server = identity.model === null ? null : llm;
      const line: SavedRun = {
        ...identity,
        textHash,
        serverVersion: server?.serverVersion ?? null,
        timeoutMs: server?.timeoutMs ?? null,
        commit: input.commit,
        at: clock.date().toISOString(),
        run: {
          caseId: review.id,
          repeat,
          latencyMs,
          result,
          error: failure?.code ?? null,
          // The message of `unavailable` names the server, which may be a computer of the network.
          ...(failure?.code === 'invalid_output' && { message: failure.message }),
        },
      };
      appendRun(file, line);
      done.set(key, line);
      left -= 1;
      log(
        `${name} pass ${repeat}/${passes} ${review.id}: ${failure?.code ?? 'ok'} in ${(latencyMs / 1000).toFixed(1)} s, ${left} left`,
      );
      // A run that was unavailable before says more about its review than about the server.
      if (failure?.code !== 'unavailable') downInARow = 0;
      else if (!failedBefore.has(key)) downInARow += 1;
      if (downInARow === DOWN_IN_A_ROW) throw stop('three runs in a row', failure!.message);
    }
  }

  return versions.map(({ analyzer, identity, passes, slots, done }) => ({
    name: analyzer.name,
    promptVersion: identity.promptVersion,
    callSettings: identity.callSettings,
    passes,
    runs: slots.map(({ key }) => done.get(key)!),
  }));
}

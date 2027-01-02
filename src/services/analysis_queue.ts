import { promptVersionOf } from '../analyzers/llm_analyzer';
import { logError } from '../common/log_error';
import { AnalyzerError, ReviewAnalyzer } from '../contracts/analysis';
import { createLlmClient } from '../llm';
import {
  markUnfinished,
  oldestPending,
  PendingReview,
  saveFailure,
  saveResult,
} from './analysis_service';

// The database is the queue: a review waits as long as it is stored as pending. Nothing is kept
// in memory, so a restart loses no work.

const CHECK_EVERY_MS = 30_000;

let analyzer: ReviewAnalyzer | null = null;
let timer: NodeJS.Timeout | undefined;
let round: Promise<void> | null = null;
let wokenAgain = false;
let marked = false;

// Never the text of a review, nor an error message, which may hold a part of it.
const logLine = ({ _id }: PendingReview, outcome: string, details: Record<string, unknown>) =>
  console.log(
    `Analysis of review ${_id.toHexString()}: ${outcome} ${Object.entries(details)
      .filter(([, value]) => value !== null)
      .map(([name, value]) => `${name}=${value}`)
      .join(' ')}`,
  );

async function analyze(review: PendingReview, by: ReviewAnalyzer): Promise<void> {
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  let run;
  try {
    run = await by.analyze(review.text);
  } catch (error) {
    const known = error instanceof AnalyzerError ? error : null;
    const code = known?.code ?? 'unavailable';
    const prompt = promptVersionOf(by);
    logLine(review, 'failed', {
      version: by.name,
      // Only a version with a prompt uses a model.
      model: prompt && (createLlmClient().model ?? null),
      prompt,
      ms: ms(),
      error: code,
      attempts: known?.attempts ?? null,
      promptTokens: known?.promptTokens ?? 0,
      outputTokens: known?.outputTokens ?? 0,
      // A failed analysis never reaches the quote check, so it rejected none.
      rejectedQuotes: known?.attempts === undefined ? null : 0,
      unexpected: known ? null : error instanceof Error ? error.name : typeof error,
    });
    return saveFailure(review, code);
  }
  logLine(review, 'done', {
    version: by.name,
    model: run.model,
    prompt: run.promptVersion,
    ms: ms(),
    attempts: run.attempts,
    promptTokens: run.promptTokens,
    outputTokens: run.outputTokens,
    rejectedQuotes: run.rejectedQuotes,
  });
  await saveResult(review, by.name, run);
}

async function analyzeAll(): Promise<void> {
  try {
    if (!marked) await markUnfinished();
    marked = true;
    while (analyzer) {
      const review = await oldestPending();
      if (!review || !analyzer) return;
      await analyze(review, analyzer);
    }
  } catch (error) {
    // The database is down. The reviews stay pending, for the next wake.
    logError(error);
  }
}

/** Looks for pending reviews now. Does nothing before `start`, as in the tests and the seed. */
export function wake(): void {
  if (!analyzer) return;
  if (round) {
    // The round may have just seen an empty queue.
    wokenAgain = true;
    return;
  }
  round = analyzeAll().finally(() => {
    round = null;
    if (!wokenAgain) return;
    wokenAgain = false;
    wake();
  });
}

/** Starts the worker. Only `server.ts` calls it. */
export function start(chosen: ReviewAnalyzer, checkEveryMs = CHECK_EVERY_MS): void {
  analyzer = chosen;
  // Finds the reviews that another process marked, and tries again after a database error.
  timer = setInterval(wake, checkEveryMs).unref();
  wake();
}

/** Resolves when no review is being analysed or waits for it. */
export async function onIdle(): Promise<void> {
  while (round) await round;
}

/** Ends the worker after the review it is at. */
export async function stop(): Promise<void> {
  clearInterval(timer);
  analyzer = null;
  marked = false;
  await onIdle();
}

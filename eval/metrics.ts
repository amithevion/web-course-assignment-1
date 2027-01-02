import { ASPECT_LABELS, ASPECTS, AspectLabel, Findings } from '../src/contracts/analysis';
import { ratingMismatch } from '../src/services/rating_mismatch';
import { BinaryScore, CaseRun, LabelledReview, VersionMetrics } from './types';

/** One field of one run: the label a person gave, and the answer; null from a failed run. */
interface Pair<T> {
  expected: T;
  given: T | null;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const ratio = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);
const mean = (values: number[]) => ratio(sum(values), values.length);
const shareOf = <T>(items: T[], test: (item: T) => boolean) =>
  ratio(items.filter(test).length, items.length);

/** How well the answers find one value: of all those given, and of all those labelled. */
function scoreOf<T>(pairs: Pair<T>[], value: T): BinaryScore {
  const hits = pairs.filter((pair) => pair.expected === value && pair.given === value).length;
  const given = pairs.filter((pair) => pair.given === value).length;
  const expected = pairs.filter((pair) => pair.expected === value).length;
  return {
    precision: ratio(hits, given),
    recall: ratio(hits, expected),
    f1: ratio(2 * hits, given + expected),
  };
}

// A failed run has no verdict. It counts as the wrong one: a miss, or a false alarm.
const verdicts = (pairs: Pair<boolean>[]): BinaryScore =>
  scoreOf(
    pairs.map(({ expected, given }) => ({ expected, given: given ?? !expected })),
    true,
  );

const wordsOf = (quote: string) =>
  quote
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‘’‛\u05F3]/g, "'")
    .match(/[\p{L}\p{M}\p{N}]+(?:'\p{L}+)*/gu) ?? [];

/** F1 on words; a word that is there twice counts twice. */
function overlap(given: string, expected: string): number {
  const [givenWords, expectedWords] = [wordsOf(given), wordsOf(expected)];
  const left = [...expectedWords];
  const shared = givenWords.filter((word) => {
    const at = left.indexOf(word);
    if (at !== -1) left.splice(at, 1);
    return at !== -1;
  });
  return ratio(2 * shared.length, givenWords.length + expectedWords.length);
}

const ascending = (values: number[]) => [...values].sort((a, b) => a - b);

function median(values: number[]): number {
  const sorted = ascending(values);
  const middle = sorted.length / 2;
  return mean(sorted.slice(Math.ceil(middle) - 1, Math.floor(middle) + 1));
}

/** The nearest rank, so it is always a latency that was measured. */
const p95 = (values: number[]) => ascending(values)[Math.ceil(values.length * 0.95) - 1] ?? 0;

// Quotes and the reason may differ between the runs of a stable case.
const verdictKey = ({ aspects, spoiler, sentiment }: Findings) =>
  JSON.stringify([ASPECTS.map((aspect) => aspects[aspect].label), spoiler.hasSpoiler, sentiment]);

function isStable(runs: CaseRun[]): boolean {
  const keys = runs.map(({ result }) => result && verdictKey(result.findings));
  return keys.length > 0 && keys[0] !== null && keys.every((key) => key === keys[0]);
}

/** The metrics of one version; `VersionMetrics` says what each one means. */
export function score(cases: LabelledReview[], runs: CaseRun[]): VersionMetrics {
  const byId = new Map(cases.map((review) => [review.id, review]));
  const rows = runs.map((run) => {
    const review = byId.get(run.caseId);
    if (!review) throw new Error(`${run.caseId} is not in the dataset.`);
    return { run, review, expected: review.expected, findings: run.result?.findings ?? null };
  });
  const finished = runs.flatMap(({ result }) => (result ? [result] : []));

  const aspects = rows.flatMap(({ expected, findings }) =>
    ASPECTS.map((aspect) => ({
      expected: expected.aspects[aspect],
      given: findings?.aspects[aspect] ?? null,
    })),
  );
  const labels: Pair<AspectLabel>[] = aspects.map(({ expected, given }) => ({
    expected: expected.label,
    given: given?.label ?? null,
  }));
  const overlaps = aspects.flatMap(({ expected, given }) =>
    expected.quote !== null && given && given.quote !== null
      ? [overlap(given.quote, expected.quote)]
      : [],
  );
  const accepted = aspects.filter(({ given }) => given && given.quote !== null).length;
  const rejected = sum(finished.map(({ rejectedQuotes }) => rejectedQuotes));
  const latencies = runs.map(({ latencyMs }) => latencyMs);

  return {
    validFirstTry: shareOf(runs, ({ result }) => result?.attempts === 1),
    validAfterRetry: ratio(finished.length, runs.length),
    aspectAccuracy: shareOf(labels, ({ expected, given }) => expected === given),
    aspectMacroF1: mean(ASPECT_LABELS.map((label) => scoreOf(labels, label).f1)),
    sentimentAccuracy: shareOf(
      rows,
      ({ expected, findings }) => findings?.sentiment === expected.sentiment,
    ),
    quotesFound: ratio(accepted, accepted + rejected),
    quoteOverlap: mean(overlaps),
    spoiler: verdicts(
      rows.map(({ expected, findings }) => ({
        expected: expected.hasSpoiler,
        given: findings && findings.spoiler.hasSpoiler,
      })),
    ),
    mismatch: verdicts(
      rows.map(({ review, expected, findings }) => ({
        expected: expected.ratingMismatch,
        given: findings && ratingMismatch(review.rating, findings.sentiment),
      })),
    ),
    latencyMedianMs: median(latencies),
    latencyP95Ms: p95(latencies),
    promptTokensPerReview: mean(finished.map(({ promptTokens }) => promptTokens)),
    outputTokensPerReview: mean(finished.map(({ outputTokens }) => outputTokens)),
    stableCases: shareOf(cases, ({ id }) => isStable(runs.filter(({ caseId }) => caseId === id))),
  };
}

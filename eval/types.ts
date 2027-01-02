import { AnalyzerError, AnalyzerRun, Findings, Sentiment } from '../src/contracts/analysis';

/** One review of the dataset, with the answer a person gave for it. */
export interface LabelledReview {
  id: string;
  /** For the mismatch metric only: an analyzer never receives it. */
  rating: number;
  text: string;
  expected: {
    aspects: Findings['aspects'];
    hasSpoiler: boolean;
    sentiment: Sentiment;
    /** A person's own label, so that the mismatch rule itself is tested. */
    ratingMismatch: boolean;
  };
}

/** One call of one analyzer on one case: either its result or the error code. */
export interface CaseRun {
  caseId: string;
  /** From 1. */
  repeat: number;
  latencyMs: number;
  result: AnalyzerRun | null;
  error: AnalyzerError['code'] | null;
}

export interface BinaryScore {
  precision: number;
  recall: number;
  f1: number;
}

/**
 * One row of the comparison table. Shares are from 0 to 1. A failed run counts as wrong on every
 * field and is never skipped; a zero denominator gives 0, never NaN.
 */
export interface VersionMetrics {
  /** Runs with a valid answer on the first call. */
  validFirstTry: number;
  /** Runs with a valid answer, the retry included. */
  validAfterRetry: number;
  /** Over all aspects of all runs. */
  aspectAccuracy: number;
  /** All aspects of all runs pooled: the mean of the F1 of the four labels. */
  aspectMacroF1: number;
  /** Runs whose sentiment is the labelled one. */
  sentimentAccuracy: number;
  /** Accepted quotes out of all the model gave (accepted + rejectedQuotes). */
  quotesFound: number;
  /** F1 on words against the labelled quote, over the aspects where both have a quote. */
  quoteOverlap: number;
  /** `hasSpoiler` against the label. */
  spoiler: BinaryScore;
  /** `ratingMismatch(rating, sentiment of the run)` against `expected.ratingMismatch`. */
  mismatch: BinaryScore;
  /** The latencies cover all runs. */
  latencyMedianMs: number;
  latencyP95Ms: number;
  /** The token counts are averaged over the finished runs. */
  promptTokensPerReview: number;
  outputTokensPerReview: number;
  /** Cases with the same aspect labels, `hasSpoiler` and sentiment in all runs. */
  stableCases: number;
}

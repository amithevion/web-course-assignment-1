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

/** One row of the comparison table. Shares are from 0 to 1. */
export interface VersionMetrics {
  validFirstTry: number;
  validAfterRetry: number;
  aspectAccuracy: number;
  aspectMacroF1: number;
  quotesFound: number;
  quoteOverlap: number;
  spoiler: BinaryScore;
  mismatch: BinaryScore;
  latencyMedianMs: number;
  latencyP95Ms: number;
  promptTokensPerReview: number;
  outputTokensPerReview: number;
  /** Cases with the same answer in all their runs. */
  stableCases: number;
}

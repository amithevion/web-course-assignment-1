export const ASPECTS = ['acting', 'plot', 'directing', 'cinematography', 'music'] as const;
export const ASPECT_LABELS = ['positive', 'negative', 'mixed', 'not_mentioned'] as const;
export const SENTIMENTS = ['positive', 'negative', 'mixed', 'neutral'] as const;
export const ANALYZERS = ['rules', 'llm-basic', 'llm-improved'] as const;

export type Aspect = (typeof ASPECTS)[number];
export type AspectLabel = (typeof ASPECT_LABELS)[number];
export type Sentiment = (typeof SENTIMENTS)[number];
export type AnalyzerName = (typeof ANALYZERS)[number];

export interface Findings {
  aspects: Record<Aspect, { label: AspectLabel; quote: string | null }>;
  spoiler: { hasSpoiler: boolean; reason: string };
  sentiment: Sentiment;
}

export interface AnalyzerRun {
  /** After the quote check. */
  findings: Findings;
  model: string | null;
  promptVersion: string | null;
  /** 1, or 2 after a retry. */
  attempts: number;
  rejectedQuotes: number;
  /** The token counts include both calls when there was a retry. */
  promptTokens: number;
  outputTokens: number;
  /** For the failure analysis; never stored in the review. */
  beforeQuoteCheck?: Findings;
}

export class AnalyzerError extends Error {
  constructor(
    readonly code: 'unavailable' | 'invalid_output',
    message: string,
    /** The tokens spent before the failure. */
    readonly promptTokens = 0,
    readonly outputTokens = 0,
    /** As in AnalyzerRun, when the analyzer knows it. */
    readonly attempts?: number,
  ) {
    super(message);
  }
}

export interface ReviewAnalyzer {
  readonly name: AnalyzerName;
  /** Rejects only with AnalyzerError. */
  analyze(text: string): Promise<AnalyzerRun>;
}

export interface LlmRequest {
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  /** JSON Schema. */
  schema: object;
  maxTokens: number;
}

export interface LlmResponse {
  json: unknown;
  model: string;
  promptTokens: number;
  outputTokens: number;
}

export interface LlmClient {
  /** The configured model, when the client can say it. */
  readonly model?: string;
  generateJson(request: LlmRequest): Promise<LlmResponse>;
}

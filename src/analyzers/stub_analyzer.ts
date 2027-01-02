import { AnalyzerName, ASPECTS, Findings, ReviewAnalyzer } from '../contracts/analysis';

/** Stands in for a version that is not built yet: it calls no model and finds nothing. */
export function createStubAnalyzer(name: AnalyzerName): ReviewAnalyzer {
  return {
    name,
    async analyze() {
      const aspects = Object.fromEntries(
        ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned' as const, quote: null }]),
      ) as Findings['aspects'];
      return {
        findings: { aspects, spoiler: { hasSpoiler: false, reason: '' }, sentiment: 'neutral' },
        model: null,
        promptVersion: null,
        attempts: 1,
        rejectedQuotes: 0,
        promptTokens: 0,
        outputTokens: 0,
      };
    },
  };
}

import {
  ANALYZERS,
  AnalyzerError,
  AnalyzerRun,
  ASPECT_LABELS,
  ASPECTS,
  Findings,
  SENTIMENTS,
} from '../../contracts/analysis';

describe('analysis contract (E05-REQ-01)', () => {
  test('names the aspects, labels, sentiments and analyzer versions', () => {
    expect(ASPECTS).toEqual(['acting', 'plot', 'directing', 'cinematography', 'music']);
    expect(ASPECT_LABELS).toEqual(['positive', 'negative', 'mixed', 'not_mentioned']);
    expect(SENTIMENTS).toEqual(['positive', 'negative', 'mixed', 'neutral']);
    expect(ANALYZERS).toEqual(['rules', 'llm-basic', 'llm-improved']);
  });

  test('lets a run keep what the model answered before the quote check', () => {
    const findings: Findings = {
      aspects: Object.fromEntries(
        ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
      ) as Findings['aspects'],
      spoiler: { hasSpoiler: false, reason: '' },
      sentiment: 'neutral',
    };
    const run: AnalyzerRun = {
      findings,
      model: 'llama3.1:8b',
      promptVersion: 'basic-1',
      attempts: 1,
      rejectedQuotes: 1,
      promptTokens: 400,
      outputTokens: 200,
      beforeQuoteCheck: { ...findings, sentiment: 'positive' },
    };
    expect(run.beforeQuoteCheck?.sentiment).toBe('positive');
  });

  test.each(['unavailable', 'invalid_output'] as const)(
    'AnalyzerError is an Error that carries the code %s',
    (code) => {
      const error = new AnalyzerError(code, 'No answer.');
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(AnalyzerError);
      expect(error.code).toBe(code);
      expect(error.message).toBe('No answer.');
    },
  );

  test('AnalyzerError carries the tokens spent before the failure, none by default', () => {
    expect(new AnalyzerError('unavailable', 'No answer.')).toMatchObject({
      promptTokens: 0,
      outputTokens: 0,
    });
    expect(new AnalyzerError('invalid_output', 'Cut off.', 400, 800)).toMatchObject({
      promptTokens: 400,
      outputTokens: 800,
    });
  });

  test('AnalyzerError carries the attempts only when they are known', () => {
    expect(new AnalyzerError('unavailable', 'No answer.').attempts).toBeUndefined();
    expect(new AnalyzerError('invalid_output', 'Cut off.', 400, 800, 2).attempts).toBe(2);
  });
});

import {
  ANALYZERS,
  AnalyzerError,
  ASPECT_LABELS,
  ASPECTS,
  SENTIMENTS,
} from '../../contracts/analysis';

describe('analysis contract (E05-REQ-01)', () => {
  test('names the aspects, labels, sentiments and analyzer versions', () => {
    expect(ASPECTS).toEqual(['acting', 'plot', 'directing', 'cinematography', 'music']);
    expect(ASPECT_LABELS).toEqual(['positive', 'negative', 'mixed', 'not_mentioned']);
    expect(SENTIMENTS).toEqual(['positive', 'negative', 'mixed', 'neutral']);
    expect(ANALYZERS).toEqual(['rules', 'llm-basic', 'llm-improved']);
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
});

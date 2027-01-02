import { createAnalyzer } from '../../analyzers';
import { ANALYZERS, ASPECTS } from '../../contracts/analysis';

const saved = process.env.REVIEW_ANALYZER;

afterEach(() => {
  process.env.REVIEW_ANALYZER = saved;
});

describe('createAnalyzer (E05-REQ-04, INV-1)', () => {
  test.each(ANALYZERS)('returns the %s analyzer by name', (name) => {
    expect(createAnalyzer(name).name).toBe(name);
  });

  test.each(ANALYZERS)('returns %s when REVIEW_ANALYZER names it', (name) => {
    process.env.REVIEW_ANALYZER = name;
    expect(createAnalyzer().name).toBe(name);
  });

  test('returns llm-improved when REVIEW_ANALYZER is not set or blank', () => {
    delete process.env.REVIEW_ANALYZER;
    expect(createAnalyzer().name).toBe('llm-improved');
    process.env.REVIEW_ANALYZER = '  ';
    expect(createAnalyzer().name).toBe('llm-improved');
  });

  test('uses the rules in the tests, from .env.test', () => {
    expect(createAnalyzer().name).toBe('rules');
  });
});

describe('the stand-in analyzers (E05-REQ-06)', () => {
  const silent = { label: 'not_mentioned', quote: null };

  test.each(ANALYZERS)('%s finds nothing in a review, without calling a model', async (name) => {
    await expect(createAnalyzer(name).analyze('Great acting, weak plot.')).resolves.toEqual({
      findings: {
        aspects: Object.fromEntries(ASPECTS.map((aspect) => [aspect, silent])),
        spoiler: { hasSpoiler: false, reason: '' },
        sentiment: 'neutral',
      },
      model: null,
      promptVersion: null,
      attempts: 1,
      rejectedQuotes: 0,
      promptTokens: 0,
      outputTokens: 0,
    });
  });
});

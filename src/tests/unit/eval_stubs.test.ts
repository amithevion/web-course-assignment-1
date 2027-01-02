import { score } from '../../../eval/metrics';
import { CaseRun, LabelledReview, VersionMetrics } from '../../../eval/types';
import { createAnalyzer } from '../../analyzers';
import { ASPECTS, Findings } from '../../contracts/analysis';

const exitCode = process.exitCode;

afterEach(() => {
  process.exitCode = exitCode;
  jest.restoreAllMocks();
});

describe('the evaluation stubs', () => {
  test('score takes labelled reviews and their runs, and is not implemented yet', async () => {
    const aspects = Object.fromEntries(
      ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
    ) as Findings['aspects'];
    const review: LabelledReview = {
      id: 'dev-01',
      rating: 5,
      text: 'A fine film.',
      // The mismatch has its own label, so that the rule itself is tested.
      expected: { aspects, hasSpoiler: false, sentiment: 'positive', ratingMismatch: false },
    };
    const answered: CaseRun = {
      caseId: review.id,
      repeat: 1,
      latencyMs: 12,
      result: await createAnalyzer('rules').analyze(review.text),
      error: null,
    };
    const failed: CaseRun = { ...answered, repeat: 2, result: null, error: 'unavailable' };

    expect(() => score([review], [answered, failed])).toThrow('score is not implemented yet.');
  });

  test('the comparison table has a column for the sentiment accuracy', () => {
    const column: keyof VersionMetrics = 'sentimentAccuracy';
    expect(column).toBe('sentimentAccuracy');
  });

  test.each([
    ['eval', '../../../eval/run_eval'],
    ['reanalyze', '../../../scripts/reanalyze'],
  ])('npm run %s says that it is not implemented yet and fails', async (name, path) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await jest.isolateModulesAsync(async () => {
      await import(path);
    });
    expect(error).toHaveBeenCalledWith(`npm run ${name} is not implemented yet.`);
    expect(process.exitCode).toBe(1);
  });
});

import { score } from '../../../eval/metrics';
import { CaseRun, LabelledReview } from '../../../eval/types';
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
      expected: { aspects, hasSpoiler: false, sentiment: 'positive' },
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

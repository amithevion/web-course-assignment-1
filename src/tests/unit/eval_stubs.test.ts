import { VersionMetrics } from '../../../eval/types';

const exitCode = process.exitCode;

afterEach(() => {
  process.exitCode = exitCode;
  jest.restoreAllMocks();
});

describe('the evaluation stubs', () => {
  test('the comparison table has a column for the sentiment accuracy', () => {
    const column: keyof VersionMetrics = 'sentimentAccuracy';
    expect(column).toBe('sentimentAccuracy');
  });

  test('npm run reanalyze says that it is not implemented yet and fails', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const script: string = '../../../scripts/reanalyze';
    await jest.isolateModulesAsync(async () => {
      await import(script);
    });
    expect(error).toHaveBeenCalledWith('npm run reanalyze is not implemented yet.');
    expect(process.exitCode).toBe(1);
  });
});

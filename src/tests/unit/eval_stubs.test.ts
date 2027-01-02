import { VersionMetrics } from '../../../eval/types';

describe('the metrics of a version', () => {
  test('have a column for the sentiment accuracy', () => {
    const column: keyof VersionMetrics = 'sentimentAccuracy';
    expect(column).toBe('sentimentAccuracy');
  });
});

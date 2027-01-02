import { join } from 'path';
import { loadThresholds } from '../../../eval/gate';
import { basicPrompt } from '../../analyzers/prompts/basic';
import { improvedPrompt } from '../../analyzers/prompts/improved';
import { ANALYZERS } from '../../contracts/analysis';

// Fixed after the dev runs and before the first run on the test set.
describe('the versions that are measured on the test set', () => {
  test('use the prompts of the first dev run', () => {
    expect(basicPrompt.version).toBe('basic-9efc9b5c');
    expect(improvedPrompt.version).toBe('improved-8de88b0e');
  });

  test('all have a threshold for every measure of quality', () => {
    const thresholds = loadThresholds(join(process.cwd(), 'eval/thresholds.json'))!;
    for (const name of ANALYZERS) {
      expect(Object.keys(thresholds[name] ?? {})).toEqual(
        expect.arrayContaining([
          'validAfterRetry',
          'aspectAccuracy',
          'aspectMacroF1',
          'sentimentAccuracy',
          'spoiler.f1',
          'mismatch.f1',
        ]),
      );
    }
  });
});

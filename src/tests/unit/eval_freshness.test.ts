import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Measured, staleResults } from '../../../eval/freshness';
import { createAnalyzer } from '../../analyzers';
import { callSettingsOf, promptVersionOf } from '../../analyzers/llm_analyzer';
import { ANALYZERS } from '../../contracts/analysis';
import { DEFAULT_MODEL } from '../../llm/ollama_client';

describe('the check that a changed prompt was measured again', () => {
  const rules = { promptVersion: null, callSettings: null };
  const basic = { promptVersion: 'basic-1', callSettings: 'settings-1' };
  const improved = { promptVersion: 'improved-1', callSettings: 'settings-1' };
  const current = {
    model: 'llama3.1:8b',
    versions: { 'llm-basic': basic, 'llm-improved': improved },
  };
  const results = (changes: Partial<typeof basic> = {}, model = 'llama3.1:8b'): Measured => ({
    model,
    versions: { rules, 'llm-basic': { ...basic, ...changes }, 'llm-improved': improved },
  });

  test('passes results of the current prompts, call settings and default model', () => {
    expect(staleResults('dev', results(), current)).toEqual([]);
  });

  test('names the version whose prompt changed, and the command to run', () => {
    expect(staleResults('test', results({ promptVersion: 'basic-0' }), current)).toEqual([
      'eval/results/test.json: llm-basic was measured with prompt basic-0, call settings settings-1 and model llama3.1:8b, now they are basic-1, settings-1 and llama3.1:8b. Run `npm run eval -- --dataset test` with OLLAMA_MODEL=llama3.1:8b and commit the file.',
    ]);
  });

  test('names the version whose call settings changed', () => {
    expect(staleResults('dev', results({ callSettings: 'settings-0' }), current)).toEqual([
      expect.stringContaining(
        'llm-basic was measured with prompt basic-1, call settings settings-0',
      ),
    ]);
  });

  test('does not pass a result file that does not say its call settings', () => {
    const file = results();
    delete (file.versions['llm-basic'] as { callSettings?: string }).callSettings;
    expect(staleResults('dev', file, current)).toEqual([
      expect.stringContaining('call settings undefined'),
    ]);
  });

  test('names every model version when the results are of another model', () => {
    const failures = staleResults('dev', results({}, 'gemma3:4b'), current);
    expect(failures).toEqual([
      expect.stringContaining('llm-basic was measured'),
      expect.stringContaining('llm-improved was measured'),
    ]);
    expect(failures[0]).toContain('model gemma3:4b');
  });

  test('does not check the rules, which have no prompt and no model', () => {
    expect(staleResults('dev', { model: null, versions: { rules } }, current)).toEqual([]);
  });
});

describe('the committed results', () => {
  const current = {
    model: DEFAULT_MODEL,
    versions: Object.fromEntries(
      ANALYZERS.filter((name) => name !== 'rules').map((name) => {
        const analyzer = createAnalyzer(name);
        return [
          name,
          { promptVersion: promptVersionOf(analyzer), callSettings: callSettingsOf(analyzer) },
        ];
      }),
    ),
  };

  // A file that does not exist yet is not checked.
  test.each(['dev', 'test'])(
    'in eval/results/%s.json were measured with the current prompts, call settings and model',
    (dataset) => {
      const file = join(process.cwd(), 'eval', 'results', `${dataset}.json`);
      if (!existsSync(file)) return;
      const results = JSON.parse(readFileSync(file, 'utf8')) as Measured;
      expect(staleResults(dataset, results, current)).toEqual([]);
    },
  );
});

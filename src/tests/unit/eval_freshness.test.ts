import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Measured, staleResults } from '../../../eval/freshness';
import { createAnalyzer } from '../../analyzers';
import { promptVersionOf } from '../../analyzers/llm_analyzer';
import { ANALYZERS } from '../../contracts/analysis';
import { DEFAULT_MODEL } from '../../llm/ollama_client';

describe('the check that a changed prompt was measured again', () => {
  const current = {
    model: 'llama3.1:8b',
    promptVersions: { 'llm-basic': 'basic-1', 'llm-improved': 'improved-1' },
  };
  const results = (basic = 'basic-1', model = 'llama3.1:8b'): Measured => ({
    model,
    versions: {
      rules: { promptVersion: null },
      'llm-basic': { promptVersion: basic },
      'llm-improved': { promptVersion: 'improved-1' },
    },
  });

  test('passes results of the current prompts and the default model', () => {
    expect(staleResults('dev', results(), current)).toEqual([]);
  });

  test('names the version whose prompt changed, and the command to run', () => {
    expect(staleResults('test', results('basic-0'), current)).toEqual([
      'eval/results/test.json: llm-basic was measured with prompt basic-0 and model llama3.1:8b, now they are basic-1 and llama3.1:8b. Run `npm run eval -- --dataset test` with OLLAMA_MODEL=llama3.1:8b and commit the file.',
    ]);
  });

  test('names every model version when the results are of another model', () => {
    const failures = staleResults('dev', results('basic-1', 'gemma3:4b'), current);
    expect(failures).toEqual([
      expect.stringContaining('llm-basic was measured'),
      expect.stringContaining('llm-improved was measured'),
    ]);
    expect(failures[0]).toContain('model gemma3:4b');
  });

  test('does not check the rules, which have no prompt and no model', () => {
    const rules = { model: null, versions: { rules: { promptVersion: null } } };
    expect(staleResults('dev', rules, current)).toEqual([]);
  });
});

describe('the committed results', () => {
  const current = {
    model: DEFAULT_MODEL,
    promptVersions: Object.fromEntries(
      ANALYZERS.filter((name) => name !== 'rules').map((name) => [
        name,
        promptVersionOf(createAnalyzer(name)),
      ]),
    ),
  };

  // A file that does not exist yet is not checked.
  test.each(['dev', 'test'])(
    'in eval/results/%s.json were measured with the current prompts and the default model',
    (dataset) => {
      const file = join(process.cwd(), 'eval', 'results', `${dataset}.json`);
      if (!existsSync(file)) return;
      const results = JSON.parse(readFileSync(file, 'utf8')) as Measured;
      expect(staleResults(dataset, results, current)).toEqual([]);
    },
  );
});

import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ModelInfo, runMissing } from '../../../eval/runner';
import { LabelledReview } from '../../../eval/types';
import { createStubAnalyzer } from '../../analyzers/stub_analyzer';
import { AnalyzerError, AnalyzerName, ReviewAnalyzer } from '../../contracts/analysis';

const cases = ['one', 'two', 'three'].map(
  (text, at) => ({ id: `dev-0${at + 1}`, rating: 3, text }) as LabelledReview,
);
const llm: ModelInfo = { model: 'llama3.1:8b', digest: 'abc', serverVersion: '0.32.0' };

let folder: string;
let file: string;
let calls: string[];
let lines: string[];
let time: number;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'eval-runs-'));
  file = join(folder, 'results', 'dev.runs.jsonl');
  calls = [];
  lines = [];
  time = Date.UTC(2027, 0, 2);
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Fails the calls (the warm-up is call 1) for which `fail` gives an error; each takes 2 s. */
function fake(
  name: AnalyzerName,
  fail: (call: number, text: string) => Error | undefined = () => undefined,
  promptVersion = `${name}-1`,
): ReviewAnalyzer {
  const stub = createStubAnalyzer(name);
  let call = 0;
  return {
    ...stub,
    ...(name === 'rules' ? {} : { promptVersion }),
    async analyze(...args: [string]) {
      expect(args).toHaveLength(1);
      calls.push(`${name} ${args[0]}`);
      time += 2000;
      const error = fail(++call, args[0]);
      if (error) throw error;
      return stub.analyze(args[0]);
    },
  };
}

const run = (
  analyzers: ReviewAnalyzer[],
  changes: Partial<Parameters<typeof runMissing>[0]> = {},
) =>
  runMissing({
    cases,
    datasetHash: 'hash-1',
    analyzers,
    llm,
    file,
    commit: 'c0ffee',
    clock: { now: () => time, date: () => new Date(time) },
    log: (line) => lines.push(line),
    ...changes,
  });

const stored = () => readFileSync(file, 'utf8').split('\n').filter(Boolean);
const down = () => new AnalyzerError('unavailable', 'No answer.');
const bad = () => new AnalyzerError('invalid_output', 'Not JSON.');
const timed = () => calls.length - 1; // without the warm-up

describe('the order of the runs (E05-REQ-19, INV-1)', () => {
  test('is one warm-up per version, then full passes: 3 for a model, 1 for the rules', async () => {
    const results = await run([fake('rules'), fake('llm-basic')]);
    const pass = (name: string) => cases.map(({ text }) => `${name} ${text}`);
    expect(calls).toEqual([
      'rules one',
      ...pass('rules'),
      'llm-basic one',
      ...pass('llm-basic'),
      ...pass('llm-basic'),
      ...pass('llm-basic'),
    ]);
    expect(results.map(({ name, passes, promptVersion }) => [name, passes, promptVersion])).toEqual(
      [
        ['rules', 1, null],
        ['llm-basic', 3, 'llm-basic-1'],
      ],
    );
    expect(results[1]!.runs.map(({ run: one }) => `${one.repeat} ${one.caseId}`)).toEqual(
      [1, 2, 3].flatMap((repeat) => cases.map(({ id }) => `${repeat} ${id}`)),
    );
  });

  test('saves each run as one line as soon as it ends, and says how many are left', async () => {
    const seen: number[] = [];
    await run([
      fake('llm-basic', (call) => {
        if (call > 1) seen.push(call === 2 ? 0 : stored().length);
        return undefined;
      }),
    ]);
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(JSON.parse(stored()[0]!)).toEqual({
      dataset: 'hash-1',
      version: 'llm-basic',
      promptVersion: 'llm-basic-1',
      model: 'llama3.1:8b',
      digest: 'abc',
      serverVersion: '0.32.0',
      commit: 'c0ffee',
      at: '2027-01-02T00:00:04.000Z',
      run: {
        caseId: 'dev-01',
        repeat: 1,
        latencyMs: 2000,
        result: expect.objectContaining({ attempts: 1 }),
        error: null,
      },
    });
    expect(lines).toContain('llm-basic pass 1/3 dev-01: ok in 2.0 s, 8 left');
    expect(lines.at(-1)).toBe('llm-basic pass 3/3 dev-03: ok in 2.0 s, 0 left');
  });
});

describe('failed runs (E05-REQ-21)', () => {
  test('records the code and goes on; an invalid warm-up does not stop', async () => {
    const [result] = await run([fake('llm-basic', (call) => (call <= 2 ? bad() : undefined))]);
    expect(result!.runs).toHaveLength(9);
    expect(result!.runs[0]!.run).toMatchObject({
      result: null,
      error: 'invalid_output',
      message: 'Not JSON.',
    });
    expect(lines).toContain('llm-basic pass 1/3 dev-01: invalid_output in 2.0 s, 8 left');
  });

  test('stops when the warm-up is unavailable, and says what to do', async () => {
    await expect(run([fake('llm-basic', down)])).rejects.toThrow(
      /llm-basic.*No answer\.[\s\S]*ollama pull llama3\.1:8b[\s\S]*same command again/,
    );
    expect(calls).toHaveLength(1);
  });

  test('stops after three unavailable in a row, with all of them saved', async () => {
    const analyzer = fake('llm-basic', (call) => (call > 2 ? down() : undefined));
    await expect(run([analyzer, fake('llm-improved')])).rejects.toThrow('three runs in a row');
    expect(timed()).toBe(4);
    expect(stored()).toHaveLength(4);
  });

  test('goes on after two in a row, and does not keep the URL of the server', async () => {
    const analyzer = fake('llm-basic', (call) =>
      [2, 3, 5, 6].includes(call) ? down() : undefined,
    );
    const [result] = await run([analyzer]);
    expect(result!.runs).toHaveLength(9);
    expect(result!.runs[0]!.run).toEqual({
      caseId: 'dev-01',
      repeat: 1,
      latencyMs: 2000,
      result: null,
      error: 'unavailable',
    });
  });
});

describe('resume (E05-REQ-23)', () => {
  const killed = new TypeError('killed');
  const dieAt = (at: number) => (call: number) => (call === at ? killed : undefined);

  test('does only the missing runs after a kill in the middle of a write', async () => {
    await expect(run([fake('llm-basic', dieAt(6))])).rejects.toBe(killed);
    expect(stored()).toHaveLength(4);
    appendFileSync(file, '{"dataset":"hash-1","version":"llm-ba');

    calls = [];
    lines = [];
    const [result] = await run([fake('llm-basic')]);
    expect(calls).toEqual(
      ['llm-basic two', 'llm-basic two', 'llm-basic three'].concat(
        cases.map(({ text }) => `llm-basic ${text}`),
      ),
    );
    expect(result!.runs).toHaveLength(9);
    expect(lines[0]).toBe('llm-basic: 4 of 9 runs saved before.');
    // The broken line stays alone: the next run got its own line.
    expect(stored()).toHaveLength(10);

    calls = [];
    const again = await run([fake('llm-basic')]);
    expect(calls).toEqual([]); // not even a warm-up
    expect(again).toEqual([result]);
  });

  test('redoes the unavailable runs and keeps the invalid ones', async () => {
    await run([
      fake('llm-basic', (call) => (call === 2 ? down() : call === 3 ? bad() : undefined)),
    ]);
    calls = [];
    const [result] = await run([fake('llm-basic')]);
    expect(calls).toEqual(['llm-basic one', 'llm-basic one']);
    expect(result!.runs.map(({ run: one }) => one.error).slice(0, 3)).toEqual([
      null,
      'invalid_output',
      null,
    ]);
  });

  test.each([
    ['another prompt version', { promptVersion: 'llm-basic-2' }],
    ['another model', { llm: { ...llm, model: 'gemma3:4b' } }],
    ['another build of the model', { llm: { ...llm, digest: 'def' } }],
    ['a changed dataset', { datasetHash: 'hash-2' }],
  ])('starts fresh with %s and loses nothing', async (_name, change) => {
    const { promptVersion, ...input } = change as { promptVersion?: string };
    await run([fake('llm-basic')]);
    calls = [];
    const [result] = await run([fake('llm-basic', undefined, promptVersion)], input);
    expect(lines).toContain(
      'llm-basic: no saved run fits this prompt, model and dataset, so it starts afresh.',
    );
    expect(timed()).toBe(9);
    expect(result!.runs).toHaveLength(9);
    expect(stored()).toHaveLength(18);

    calls = [];
    await run([fake('llm-basic')]);
    expect(calls).toEqual([]);
  });

  test('keeps the runs of one version when another one starts fresh', async () => {
    await run([fake('llm-basic'), fake('llm-improved')]);
    calls = [];
    await run([fake('llm-basic'), fake('llm-improved', undefined, 'llm-improved-2')]);
    expect(calls.filter((call) => call.startsWith('llm-basic'))).toEqual([]);
    expect(calls).toHaveLength(10);
  });

  test('uses the runs of a smaller --limit', async () => {
    await run([fake('llm-basic')], { cases: cases.slice(0, 1) });
    calls = [];
    await run([fake('llm-basic')]);
    expect(timed()).toBe(6);
  });

  // The rules have no prompt version, so a change of their code would not be seen.
  test('always runs the rules again', async () => {
    await run([fake('rules')]);
    calls = [];
    const [result] = await run([fake('rules')]);
    expect(timed()).toBe(3);
    expect(result!.runs).toHaveLength(3);
  });
});

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { EvalDeps, evaluate } from '../../../eval/evaluate';
import { CaseRun, LabelledReview, VersionMetrics } from '../../../eval/types';
import { createStubAnalyzer } from '../../analyzers/stub_analyzer';
import { AnalyzerError, AnalyzerName, ASPECTS, Findings } from '../../contracts/analysis';

const aspects = Object.fromEntries(
  ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
) as Findings['aspects'];

const review = (id: string, text: string, expected: Partial<LabelledReview['expected']> = {}) => ({
  id,
  rating: 3,
  text,
  expected: {
    aspects,
    hasSpoiler: false,
    sentiment: 'neutral',
    ratingMismatch: false,
    ...expected,
  },
});

const cases = [
  review('dev-01', 'A fine film.', { hasSpoiler: true }),
  review('dev-02', 'סרט מצוין.', { hasSpoiler: true, ratingMismatch: true }),
  review('dev-03', 'A dull film.'),
];

const model = {
  model: 'llama3.1:8b',
  digest: 'abc',
  serverVersion: '0.32.0',
  timeoutMs: 240_000,
};

const binary = (value: number) => ({ precision: value, recall: value, f1: value });

/** Aspect macro-F1 is 0.5, 0.6 and 0.7 in the passes 1, 2 and 3, and 0.6 over all three. */
function fakeScore(_cases: LabelledReview[], runs: CaseRun[]): VersionMetrics {
  const repeats = runs.reduce((sum, one) => sum + one.repeat, 0) / runs.length;
  return {
    validFirstTry: 0.9,
    validAfterRetry: 1,
    aspectAccuracy: 0.875,
    aspectMacroF1: (repeats + 4) / 10,
    sentimentAccuracy: 0.9,
    quotesFound: 0.96,
    quoteOverlap: 0.71,
    spoiler: binary(0.8),
    mismatch: binary(0.75),
    latencyMedianMs: runs[0]!.latencyMs,
    latencyP95Ms: 61000,
    promptTokensPerReview: 1900,
    outputTokensPerReview: 250,
    stableCases: 0.95,
  };
}

let folder: string;
let output: string[];
let calls: string[];
let time: number;
/** What the next call of an analyzer throws, by the number of the call. */
let failures: Record<number, Error>;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'eval-'));
  output = [];
  calls = [];
  failures = {};
  time = Date.UTC(2027, 0, 2);
  write('dataset/dev.json', cases);
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function write(file: string, value: unknown) {
  mkdirSync(join(folder, file, '..'), { recursive: true });
  writeFileSync(join(folder, file), typeof value === 'string' ? value : JSON.stringify(value));
}

const results = (name = 'dev') =>
  JSON.parse(readFileSync(join(folder, 'results', `${name}.json`), 'utf8'));
const has = (file: string) => existsSync(join(folder, file));
const text = () => output.join('\n');
const table = () =>
  output
    .join('\n')
    .split('\n')
    .filter((line) => line.startsWith('|'));

const deps = (changes: Partial<EvalDeps> = {}): EvalDeps => ({
  createAnalyzer(name: AnalyzerName) {
    const stub = createStubAnalyzer(name);
    return {
      ...stub,
      ...(name === 'rules' ? {} : { promptVersion: `${name}-1`, callSettings: 'settings-1' }),
      async analyze(review: string) {
        time += 52_000;
        const failure = failures[calls.push(`${name} ${review}`)];
        if (failure) throw failure;
        return stub.analyze(review);
      },
    };
  },
  score: fakeScore,
  describeModel: async () => model,
  clock: { now: () => time, date: () => new Date(time) },
  folder,
  log: (line) => output.push(line),
  ...changes,
});

const run = (args: string[] = [], changes: Partial<EvalDeps> = {}) => evaluate(args, deps(changes));

describe('the result file (E05-REQ-20)', () => {
  test('holds every run, the metrics, the passes, the counts and where they were made', async () => {
    await expect(run()).resolves.toBe(0);
    const file = results();
    expect(file).toMatchObject({
      dataset: 'dev',
      datasetHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      cases: 3,
      limit: null,
      firstRunAt: '2027-01-02T00:01:44.000Z',
      lastRunAt: expect.stringMatching(/^2027-01-02T/),
      model: 'llama3.1:8b',
      modelDigest: 'abc',
      ollamaVersions: ['0.32.0'],
      llmTimeoutsMs: [240000],
      gitCommits: [expect.stringMatching(/^[0-9a-f]{40}$/)],
      computer: {
        cpu: expect.any(String),
        cores: expect.any(Number),
        memoryGb: expect.any(Number),
        platform: expect.any(String),
        node: process.version,
      },
      counts: { spoilers: 2, mismatches: 1, hebrew: 1 },
    });
    expect(Object.keys(file.versions)).toEqual(['rules', 'llm-basic', 'llm-improved']);
    const basic = file.versions['llm-basic'];
    expect(basic).toMatchObject({
      promptVersion: 'llm-basic-1',
      callSettings: 'settings-1',
      passes: 3,
    });
    expect(basic.runs).toHaveLength(9);
    expect(basic.runs[0]).toMatchObject({ caseId: 'dev-01', repeat: 1, latencyMs: 52_000 });
    expect(basic.metrics.aspectMacroF1).toBe(0.6);
    expect(basic.passMetrics.map((pass: VersionMetrics) => pass.aspectMacroF1)).toEqual([
      0.5, 0.6, 0.7,
    ]);
    expect(basic.range).toMatchObject({ aspectMacroF1: [0.5, 0.7], 'spoiler.f1': [0.8, 0.8] });
    expect(file.versions.rules).toMatchObject({
      promptVersion: null,
      callSettings: null,
      passes: 1,
    });
    expect(file.versions.rules.runs).toHaveLength(3);
  });

  test('scores the Hebrew cases on their own as well', async () => {
    const seen: string[][] = [];
    await run(['--versions', 'rules'], {
      score: (scored, runs) => {
        seen.push(scored.map(({ id }) => id));
        expect(new Set(runs.map(({ caseId }) => caseId))).toEqual(new Set(seen.at(-1)));
        return fakeScore(scored, runs);
      },
    });
    expect(seen).toContainEqual(['dev-02']);
    expect(results('dev-only-rules').versions.rules.hebrew.metrics).toMatchObject({
      aspectAccuracy: 0.875,
    });
  });

  test('has no name of the computer or of a folder', async () => {
    await run();
    const content = readFileSync(join(folder, 'results', 'dev.json'), 'utf8');
    expect(content).not.toContain(folder);
    expect(content).not.toContain(process.cwd());
    expect(content).not.toContain(`"${hostname()}"`);
  });

  test('is named after the dataset', async () => {
    write('dataset/test.json', cases);
    await expect(run(['--dataset', 'test', '--versions', 'rules'])).resolves.toBe(0);
    expect(results('test-only-rules')).toMatchObject({
      dataset: 'test',
      model: null,
      modelDigest: null,
    });
    expect(has('results/dev.json')).toBe(false);
  });

  test('has only these fields, and of the computer only these', async () => {
    await run();
    expect(Object.keys(results())).toEqual([
      'dataset',
      'datasetHash',
      'cases',
      'limit',
      'firstRunAt',
      'lastRunAt',
      'model',
      'modelDigest',
      'ollamaVersions',
      'llmTimeoutsMs',
      'gitCommits',
      'computer',
      'counts',
      'versions',
    ]);
    expect(Object.keys(results().computer)).toEqual([
      'cpu',
      'cores',
      'memoryGb',
      'platform',
      'node',
    ]);
  });

  test('lists every server version and commit of a resumed evaluation', async () => {
    failures = { 5: new Error('killed') };
    await expect(run(['--versions', 'llm-basic'])).resolves.toBe(1);
    // As if the first runs were made on other code.
    const file = join(folder, 'results', 'dev.runs.jsonl');
    const earlier = 'a'.repeat(40);
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(/"commit":"[0-9a-f]{40}"/g, `"commit":"${earlier}"`),
    );
    failures = {};
    const describeModel = async () => ({ ...model, serverVersion: '0.33.0', timeoutMs: 300_000 });
    await expect(run(['--versions', 'llm-basic'], { describeModel })).resolves.toBe(0);
    expect(results('dev-only-llm-basic')).toMatchObject({
      ollamaVersions: ['0.32.0', '0.33.0'],
      llmTimeoutsMs: [240000, 300000],
      gitCommits: [earlier, expect.stringMatching(/^[0-9a-f]{40}$/)],
    });
  });

  test('is recomputed after a corrected label, with no model call', async () => {
    await run();
    const { datasetHash } = results();
    write('dataset/dev.json', [review('dev-01', 'A fine film.'), cases[1], cases[2]]);
    calls = [];
    await expect(run()).resolves.toBe(0);
    expect(calls.filter((call) => call.startsWith('llm'))).toEqual([]);
    expect(results().datasetHash).not.toBe(datasetHash);
    expect(results().counts.spoilers).toBe(1);
  });

  test('is made again from the saved runs, with no further model call', async () => {
    await run();
    const first = results();
    calls = [];
    await expect(run()).resolves.toBe(0);
    expect(calls.filter((call) => call.startsWith('llm'))).toEqual([]);
    expect(results().versions['llm-basic']).toEqual(first.versions['llm-basic']);
    expect(results().lastRunAt >= first.lastRunAt).toBe(true);
  });
});

describe('the name of the result file (E05-REQ-20)', () => {
  test.each([
    [['--versions', 'rules'], 'dev-only-rules'],
    [['--versions', 'llm-improved,rules'], 'dev-only-rules-llm-improved'],
    [['--versions', 'llm-basic', '--limit', '1'], 'dev-only-llm-basic-limit1'],
    [['--versions', 'llm-improved,llm-basic,rules'], 'dev'],
  ])('with %j is %s.json', async (args, name) => {
    write('results/dev.json', 'the committed comparison');
    await expect(run(args)).resolves.toBe(0);
    expect(results(name).dataset).toBe('dev');
    expect(text()).toContain(join(folder, 'results', `${name}.json`));
    if (name !== 'dev') {
      expect(readFileSync(join(folder, 'results', 'dev.json'), 'utf8')).toBe(
        'the committed comparison',
      );
    }
  });
});

describe('the table (E05-REQ-20)', () => {
  test('is Markdown with a row per version, the Hebrew rows and the range over passes', async () => {
    await run();
    const rows = table();
    expect(rows.map((row) => row.split('|')[1]!.trim())).toEqual([
      'version',
      expect.stringMatching(/^-+$/),
      'rules',
      'rules Hebrew',
      'llm-basic',
      'llm-basic Hebrew',
      'llm-improved',
      'llm-improved Hebrew',
    ]);
    expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    expect(rows[0]!.length).toBeLessThanOrEqual(120);
    const basic = rows[4]!.split('|').map((cell) => cell.trim());
    expect(basic).toEqual([
      '',
      'llm-basic',
      '90/100',
      '87.5/60.0',
      '50.0-70.0',
      '90',
      '96/71',
      '80/80/80',
      '75/75/75',
      '52/61',
      '1900/250',
      '0.95',
      '',
    ]);
    expect(text()).toContain('Positive cases: 2 spoilers and 1 mismatches in 3 cases');
    expect(text()).toContain(join(folder, 'results', 'dev.json'));
  });

  test('has no Hebrew row without a Hebrew case', async () => {
    write('dataset/dev.json', [cases[0], cases[2]]);
    await run(['--versions', 'rules']);
    expect(table()).toHaveLength(3);
  });
});

describe('--limit (E05-REQ-19, E05-REQ-22)', () => {
  test('runs the first cases, keeps the full result file and skips the gate', async () => {
    write('thresholds.json', { rules: { aspectMacroF1: { min: 1 } } });
    write('results/dev.json', 'the full run');
    await expect(run(['--limit', '1', '--versions', 'llm-basic'])).resolves.toBe(0);
    expect(calls).toHaveLength(4);
    expect(results('dev-only-llm-basic-limit1')).toMatchObject({ cases: 1, limit: 1 });
    expect(readFileSync(join(folder, 'results', 'dev.json'), 'utf8')).toBe('the full run');
    expect(text()).toContain('The gate is skipped with --limit.');
  });
});

describe('when something goes wrong (E05-REQ-21)', () => {
  test('a model that does not answer ends with exit code 1 and the runs saved', async () => {
    const down = new AnalyzerError('unavailable', 'No answer.');
    failures = { 4: down, 5: down, 6: down };
    await expect(run(['--versions', 'llm-basic'])).resolves.toBe(1);
    expect(text()).toContain('three runs in a row');
    expect(text()).toContain('same command again');
    expect(text()).toContain(join(folder, 'results', 'dev.runs.jsonl'));
    expect(has('results/dev.runs.jsonl')).toBe(true);
    expect(has('results/dev-only-llm-basic.json')).toBe(false);
  });

  test('says how many runs to do again when a few were unavailable', async () => {
    failures = { 2: new AnalyzerError('unavailable', 'No answer.') };
    await expect(run(['--versions', 'llm-basic'])).resolves.toBe(0);
    expect(text()).toContain('1 run failed as unavailable');
  });

  test('any other error ends with exit code 1, and the next command goes on', async () => {
    failures = { 5: new Error('disk on fire') };
    await expect(run(['--versions', 'llm-basic'])).resolves.toBe(1);
    expect(text()).toContain('disk on fire');
    calls = [];
    failures = {};
    await expect(run(['--versions', 'llm-basic'])).resolves.toBe(0);
    expect(calls).toHaveLength(7);
  });

  test('a server that cannot be asked stops before any call', async () => {
    const describeModel = async () => {
      throw new AnalyzerError('unavailable', 'No answer from the server.');
    };
    await expect(run([], { describeModel })).resolves.toBe(1);
    expect(calls).toEqual([]);
    expect(text()).toContain('No answer from the server.');
    expect(text()).toContain('ollama serve');
    // The rules need no server.
    await expect(run(['--versions', 'rules'], { describeModel })).resolves.toBe(0);
  });

  test('without score the runs are saved, the file has no metrics and it says so', async () => {
    const score = () => {
      throw new Error('score is not implemented yet.');
    };
    await expect(run(['--versions', 'llm-basic'], { score })).resolves.toBe(1);
    expect(text()).toContain('score is not implemented yet.');
    expect(text()).toContain('runs are saved');
    expect(table()).toEqual([]);
    expect(results('dev-only-llm-basic').versions['llm-basic'].runs).toHaveLength(9);
    expect(results('dev-only-llm-basic').versions['llm-basic']).not.toHaveProperty('metrics');

    calls = [];
    await expect(run(['--versions', 'llm-basic'])).resolves.toBe(0);
    expect(calls).toEqual([]);
  });

  test.each([
    [['--limit', 'all'], '--limit'],
    [['--dataset', 'test'], 'does not exist'],
  ])('%j ends with exit code 1 before any call', async (args, message) => {
    await expect(run(args)).resolves.toBe(1);
    expect(text()).toContain(message);
    expect(calls).toEqual([]);
  });
});

describe('the gate (E05-REQ-22)', () => {
  const gate = async (thresholds: unknown, changes: Partial<EvalDeps> = {}) => {
    write('thresholds.json', thresholds);
    return run(['--versions', 'rules,llm-basic'], changes);
  };

  test('is not there without a thresholds file, and one line says so', async () => {
    await expect(run()).resolves.toBe(0);
    expect(output.filter((line) => line.includes('thresholds.json'))).toHaveLength(1);
  });

  test('passes when every metric is within its limits', async () => {
    await expect(
      gate({
        rules: { aspectMacroF1: { min: 0.5 }, latencyP95Ms: { max: 61000 } },
        'llm-basic': { 'spoiler.f1': { min: 0.8, max: 0.8 } },
        // Not run, so not checked.
        'llm-improved': { aspectMacroF1: { min: 1 } },
      }),
    ).resolves.toBe(0);
    expect(text()).toContain('Gate passed: 3 thresholds.');
  });

  test('names each version that ran without a threshold', async () => {
    write('thresholds.json', { 'llm-basic': { aspectMacroF1: { min: 0.5 } }, rules: {} });
    await expect(run()).resolves.toBe(0);
    expect(output.filter((line) => line.includes('no threshold'))).toEqual([
      'The gate has no threshold for rules.',
      'The gate has no threshold for llm-improved.',
    ]);
    expect(text()).toContain('Gate passed: 1 thresholds.');
  });

  test('does not say that it passed when it checked nothing', async () => {
    await expect(gate({ 'llm-improved': { aspectMacroF1: { min: 1 } } })).resolves.toBe(0);
    expect(text()).toContain('The gate has no threshold for llm-basic.');
    expect(text()).not.toContain('Gate passed');
  });

  test.each([
    [
      'under its min',
      { aspectMacroF1: { min: 0.61 } },
      'llm-basic aspectMacroF1 is 0.6',
      'min 0.61',
    ],
    ['over its max', { latencyP95Ms: { max: 60000 } }, 'llm-basic latencyP95Ms is 61000', 'max'],
    ['nested', { 'mismatch.recall': { min: 0.9 } }, 'llm-basic mismatch.recall is 0.75', 'min 0.9'],
  ])('fails on a metric %s and names it', async (_name, limits, named, limit) => {
    await expect(gate({ 'llm-basic': limits })).resolves.toBe(1);
    expect(text()).toContain(named);
    expect(text()).toContain(limit);
    expect(has('results/dev-only-rules-llm-basic.json')).toBe(true);
  });

  test.each([
    ['NaN', NaN],
    ['missing', undefined],
  ])('fails on a metric that is %s', async (_name, value) => {
    const score = (scored: LabelledReview[], runs: CaseRun[]) => ({
      ...fakeScore(scored, runs),
      quoteOverlap: value as number,
    });
    await expect(gate({ rules: { quoteOverlap: { min: 0 } } }, { score })).resolves.toBe(1);
    expect(text()).toContain('rules quoteOverlap');
  });

  test.each([
    ['an unknown version', { 'llm-best': { aspectMacroF1: { min: 0 } } }, 'llm-best'],
    ['an unknown metric', { rules: { aspectF1: { min: 0 } } }, 'aspectF1'],
    ['a group as a metric', { rules: { spoiler: { min: 0 } } }, 'spoiler'],
    ['an unknown limit', { rules: { aspectMacroF1: { atLeast: 0 } } }, 'atLeast'],
    ['no limit', { rules: { aspectMacroF1: {} } }, 'min or a max'],
    ['no JSON', '{', 'JSON'],
  ])('stops before any call on %s', async (_name, thresholds, named) => {
    await expect(gate(thresholds)).resolves.toBe(1);
    expect(text()).toContain(named);
    expect(text()).toContain('thresholds.json');
    expect(calls).toEqual([]);
  });
});

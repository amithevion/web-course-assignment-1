import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ASPECTS } from '../../contracts/analysis';

const root = process.cwd();
const folder = mkdtempSync(join(tmpdir(), 'eval-command-'));
// What the server takes for each answer, so that the latencies have something to measure.
const DELAY_MS = 120;

const dataset = ['Great acting.', 'Weak acting.'].map((text, at) => ({
  id: `dev-0${at + 1}`,
  rating: 3,
  text,
  expected: {
    aspects: Object.fromEntries(
      ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
    ),
    hasSpoiler: false,
    sentiment: 'neutral',
    ratingMismatch: false,
  },
}));

const answer = {
  aspects: Object.fromEntries(
    ASPECTS.map((aspect) => [aspect, { quote: '', label: 'not_mentioned' }]),
  ),
  spoiler: { reason: '', hasSpoiler: false },
  sentiment: 'neutral',
};

let asked: string[];
// Plays Ollama on a free port.
const server = createServer((req, res) => {
  asked.push(req.url!);
  req.resume();
  req.on('end', () => {
    const bodies: Record<string, object> = {
      '/api/version': { version: '0.32.0' },
      '/api/tags': { models: [{ name: 'gemma3:4b', digest: 'abc' }] },
      '/api/chat': { model: 'gemma3:4b', message: { content: JSON.stringify(answer) } },
    };
    const delay = req.url === '/api/chat' ? DELAY_MS : 0;
    setTimeout(() => res.end(JSON.stringify(bodies[req.url!])), delay);
  });
});

beforeAll((done) => {
  mkdirSync(join(folder, 'eval', 'dataset'), { recursive: true });
  writeFileSync(join(folder, 'eval', 'dataset', 'dev.json'), JSON.stringify(dataset));
  // The command reads .env in the folder it runs in.
  writeFileSync(join(folder, '.env'), 'OLLAMA_MODEL=gemma3:4b\n');
  server.listen(0, '127.0.0.1', done);
});

afterAll((done) => {
  rmSync(folder, { recursive: true, force: true });
  server.closeAllConnections();
  server.close(done);
});

/** `npm run eval`, in a folder of its own. */
function command(...args: string[]) {
  asked = [];
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    OLLAMA_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  };
  delete env.OLLAMA_MODEL;
  delete env.LLM_TIMEOUT_MS;
  const child = spawn(
    process.execPath,
    [require.resolve('ts-node/dist/bin.js'), join(root, 'eval', 'run_eval.ts'), ...args],
    { cwd: folder, env },
  );
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  return new Promise<{ code: number | null; output: string }>((resolve) =>
    child.on('close', (code) => resolve({ code, output })),
  );
}

describe('the command npm run eval (E05-REQ-19, E05-REQ-20, E05-REQ-23, INV-4)', () => {
  const chats = () => asked.filter((url) => url === '/api/chat').length;
  const results = () =>
    JSON.parse(
      readFileSync(join(folder, 'eval', 'results', 'dev-only-rules-llm-basic.json'), 'utf8'),
    );

  test('runs the versions against the server, and again without a model call', async () => {
    const first = await command('--versions', 'rules,llm-basic');
    expect(chats()).toBe(7); // a warm-up and 3 passes over 2 cases
    expect(first.output).toContain('llm-basic pass 3/3 dev-02: ok');
    // `score` is not written yet; the command has to work before and after it is.
    expect(first.code).toBe(first.output.includes('The metrics are not computed') ? 1 : 0);
    expect(results()).toMatchObject({
      model: 'gemma3:4b',
      modelDigest: 'abc',
      ollamaVersions: ['0.32.0'],
    });
    expect(results().versions['llm-basic'].runs).toHaveLength(6);
    expect(results().versions['llm-basic'].promptVersion).toMatch(/^basic-[0-9a-f]{8}$/);
    for (const { latencyMs } of results().versions['llm-basic'].runs) {
      // A timer may fire a little early.
      expect(latencyMs).toBeGreaterThanOrEqual(DELAY_MS - 5);
      expect(latencyMs).toBeLessThan(30_000);
    }

    const again = await command('--versions', 'rules,llm-basic');
    expect(chats()).toBe(0);
    expect(again.output).toContain('llm-basic: 6 of 6 runs saved before.');
    expect(results().versions['llm-basic'].runs).toHaveLength(6);
  }, 60_000);

  test('stops on an unknown option', async () => {
    const { code, output } = await command('--datset', 'test');
    expect(code).toBe(1);
    expect(output).toContain("Unknown option '--datset'");
    expect(asked).toEqual([]);
  }, 30_000);
});

describe('what is committed (E05-REQ-20)', () => {
  test('is the full comparison, not the saved runs, a quick check or some versions', () => {
    const ignored = readFileSync(join(root, '.gitignore'), 'utf8').split('\n');
    for (const name of ['*.jsonl', '*-limit*.json', '*-only-*.json']) {
      const pattern = `eval/results/${name}`;
      expect(ignored).toContain(pattern);
    }
    // Prettier must not fail CI on a committed result file.
    expect(readFileSync(join(root, '.prettierignore'), 'utf8').split('\n')).toContain(
      'eval/results',
    );
  });
});

import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { AnalyzerError } from '../../contracts/analysis';
import { describeLlm } from '../../llm';

const saved = { ...process.env };
let answers: Record<string, { status?: number; body: unknown }>;
let asked: string[];

// Plays Ollama on a free port.
const server = createServer((req, res) => {
  asked.push(`${req.method} ${req.url}`);
  const { status = 200, body } = answers[req.url!] ?? { status: 404, body: 'not found' };
  res.writeHead(status);
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
});

beforeAll((done) => {
  server.listen(0, '127.0.0.1', done);
});

afterAll((done) => {
  server.closeAllConnections();
  server.close(done);
});

beforeEach(() => {
  asked = [];
  answers = {
    '/api/version': { body: { version: '0.32.0' } },
    '/api/tags': {
      body: {
        models: [
          { name: 'gemma3:4b', digest: 'aaa' },
          { name: 'llama3.1:8b', digest: 'bbb' },
          { name: 'mistral:latest', digest: 'ccc' },
        ],
      },
    },
  };
  delete process.env.OLLAMA_MODEL;
  delete process.env.LLM_TIMEOUT_MS;
  process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterEach(() => {
  process.env = { ...saved };
});

describe('what the evaluation records about the model (E05-REQ-20, INV-5)', () => {
  test('is the configured model, its digest, the server version and the time limit', async () => {
    await expect(describeLlm()).resolves.toEqual({
      model: 'llama3.1:8b',
      digest: 'bbb',
      serverVersion: '0.32.0',
      timeoutMs: 240000,
    });
    expect(asked.sort()).toEqual(['GET /api/tags', 'GET /api/version']);
  });

  test('has the time limit of LLM_TIMEOUT_MS', async () => {
    process.env.LLM_TIMEOUT_MS = '300000';
    await expect(describeLlm()).resolves.toMatchObject({ timeoutMs: 300000 });
  });

  test('finds a model that is named without its tag', async () => {
    process.env.OLLAMA_MODEL = 'mistral';
    await expect(describeLlm()).resolves.toMatchObject({ model: 'mistral', digest: 'ccc' });
  });

  test('has no digest for a model that is not there', async () => {
    process.env.OLLAMA_MODEL = 'qwen3:8b';
    await expect(describeLlm()).resolves.toMatchObject({ model: 'qwen3:8b', digest: null });
  });

  test.each([
    ['an error status', { status: 500, body: 'broken' }],
    ['another shape', { body: { hello: 1 } }],
    ['no JSON', { body: '<html>' }],
  ])('rejects as unavailable on %s, so that no run is taken for another', async (_name, answer) => {
    answers['/api/tags'] = answer;
    await expect(describeLlm()).rejects.toMatchObject({ code: 'unavailable' });
  });

  test('rejects as unavailable when nothing listens', async () => {
    process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:1';
    await expect(describeLlm()).rejects.toBeInstanceOf(AnalyzerError);
  });
});

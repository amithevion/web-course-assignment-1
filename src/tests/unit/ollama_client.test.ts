import { createServer, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { AnalyzerError, LlmRequest } from '../../contracts/analysis';
import { createLlmClient } from '../../llm';

const saved = { ...process.env };

let reply: (res: ServerResponse) => void;
let received: { method?: string; url?: string; body: unknown }[];

// Plays Ollama on a free port.
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    received.push({ method: req.method, url: req.url, body: JSON.parse(body) });
    reply(res);
  });
});
const address = () => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

beforeAll((done) => {
  server.listen(0, '127.0.0.1', done);
});

afterAll((done) => {
  server.closeAllConnections();
  server.close(done);
});

beforeEach(() => {
  received = [];
  for (const name of ['OLLAMA_MODEL', 'LLM_TIMEOUT_MS']) delete process.env[name];
  process.env.OLLAMA_BASE_URL = address();
});

afterEach(() => {
  process.env = { ...saved };
  jest.restoreAllMocks();
});

const send = (status: number, body: unknown) => (res: ServerResponse) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

const ollamaAnswer = (changes: object = {}) => ({
  model: 'llama3.1:8b',
  message: { role: 'assistant', content: '{"sentiment":"mixed"}' },
  done: true,
  done_reason: 'stop',
  prompt_eval_count: 321,
  eval_count: 45,
  ...changes,
});

const request: LlmRequest = {
  messages: [
    { role: 'system', content: 'Analyse.' },
    { role: 'user', content: 'A fine film.' },
  ],
  schema: { type: 'object', properties: { sentiment: { type: 'string' } } },
  maxTokens: 800,
};

const generate = () => createLlmClient().generateJson(request);

async function failure(code: AnalyzerError['code'], ...parts: string[]) {
  const error: unknown = await generate().then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AnalyzerError);
  expect((error as AnalyzerError).code).toBe(code);
  for (const part of parts) expect((error as AnalyzerError).message).toContain(part);
  return error as AnalyzerError;
}

describe('the request to Ollama (E05-REQ-09)', () => {
  test('is the model, the messages and the settings that the client names', async () => {
    reply = send(200, ollamaAnswer());
    const client = createLlmClient();
    await client.generateJson(request);
    const { model, messages, ...settings } = received[0]!.body as Record<string, unknown>;
    expect([model, messages]).toEqual(['llama3.1:8b', request.messages]);
    expect(client.requestSettings(request.schema, request.maxTokens)).toEqual(settings);
  });

  test('is a POST to /api/chat with the schema as format and fixed options', async () => {
    reply = send(200, ollamaAnswer());
    await generate();
    expect(received).toEqual([
      {
        method: 'POST',
        url: '/api/chat',
        body: {
          model: 'llama3.1:8b',
          messages: request.messages,
          stream: false,
          format: request.schema,
          options: { temperature: 0, num_ctx: 8192, num_predict: 800 },
        },
      },
    ]);
  });

  test('goes to the local Ollama and waits 240 seconds when nothing is set', async () => {
    delete process.env.OLLAMA_BASE_URL;
    const fetched = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(ollamaAnswer())));
    const limit = jest.spyOn(AbortSignal, 'timeout');

    await generate();
    expect(fetched).toHaveBeenCalledWith('http://127.0.0.1:11434/api/chat', expect.anything());
    expect(limit).toHaveBeenCalledWith(240_000);
  });

  test('reads the address and the model when the client is created', async () => {
    reply = send(200, ollamaAnswer());
    process.env.OLLAMA_BASE_URL = `${address()}/`;
    process.env.OLLAMA_MODEL = 'qwen3:4b';
    const client = createLlmClient();
    process.env.OLLAMA_MODEL = 'another-model';
    process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:1';

    await client.generateJson(request);
    expect(received).toMatchObject([{ url: '/api/chat', body: { model: 'qwen3:4b' } }]);
  });
});

describe('the answer of Ollama (E05-REQ-10)', () => {
  test('gives the parsed JSON, the model and the token counts', async () => {
    reply = send(200, ollamaAnswer());
    await expect(generate()).resolves.toEqual({
      json: { sentiment: 'mixed' },
      model: 'llama3.1:8b',
      promptTokens: 321,
      outputTokens: 45,
    });
  });

  test('counts a missing token count as 0, and needs no done_reason', async () => {
    reply = send(
      200,
      ollamaAnswer({
        prompt_eval_count: undefined,
        eval_count: undefined,
        done_reason: undefined,
      }),
    );
    await expect(generate()).resolves.toMatchObject({ promptTokens: 0, outputTokens: 0 });
  });
});

describe('a model that is down (E05-REQ-11)', () => {
  test('is unavailable on a server error', async () => {
    reply = send(500, { error: 'an error was encountered while running the model' });
    await failure('unavailable', '500', 'while running the model');
  });

  test('is unavailable when the model is missing, and keeps the message of Ollama', async () => {
    reply = send(404, { error: "model 'llama3.1:8b' not found" });
    await failure('unavailable', '404', "model 'llama3.1:8b' not found");
  });

  test('is unavailable when nothing listens', async () => {
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const { port } = closed.address() as AddressInfo;
    await new Promise((resolve) => closed.close(resolve));
    process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${port}`;
    await failure('unavailable', 'ECONNREFUSED');
  });

  test.each([
    ['no answer starts', () => undefined],
    [
      'the answer stops halfway',
      (res: ServerResponse) => {
        res.writeHead(200);
        res.write('{"model":');
      },
    ],
  ])('is unavailable when %s within LLM_TIMEOUT_MS', async (_case, slow) => {
    process.env.LLM_TIMEOUT_MS = '200';
    reply = slow;
    await failure('unavailable', 'timeout');
  });

  test.each([
    ['a page', '<html>hello</html>'],
    ['other JSON', { status: 'ok' }],
  ])('is unavailable when the address answers with %s, not as Ollama', async (_case, body) => {
    reply = send(200, body);
    await failure('unavailable', 'not an Ollama answer');
  });
});

describe('a broken answer (E05-REQ-12)', () => {
  const spent = { promptTokens: 321, outputTokens: 45 };

  test('is invalid_output when the content is not JSON, with the tokens it took', async () => {
    reply = send(200, ollamaAnswer({ message: { content: 'Sure! Here is the analysis.' } }));
    await expect(failure('invalid_output', 'not JSON')).resolves.toMatchObject(spent);
  });

  test('is invalid_output when the answer was cut off, also if it parses', async () => {
    reply = send(200, ollamaAnswer({ done_reason: 'length' }));
    await expect(failure('invalid_output', 'cut off', '800')).resolves.toMatchObject(spent);
  });
});

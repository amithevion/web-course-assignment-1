import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, IncomingHttpHeaders, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { createAnalyzer } from '../../analyzers';
import {
  callSettingsOf,
  createLlmAnalyzer,
  createPromptAnalyzer,
  promptVersionOf,
} from '../../analyzers/llm_analyzer';
import { improvedPrompt } from '../../analyzers/prompts/improved';
import { ASPECTS } from '../../contracts/analysis';
import { createLlmClient } from '../../llm';
import { startTracing } from '../../tracing';

jest.setTimeout(30_000);

const root = process.cwd();
const saved = { ...process.env };

// In the review, in the answer and in the error of the model: no span may hold it.
const MARKER = 'Zyzzyva';
const review = `${MARKER} acting was superb.`;

const answer = {
  aspects: Object.fromEntries(
    ASPECTS.map((aspect) => [aspect, { quote: '', label: 'not_mentioned' }]),
  ),
  spoiler: { reason: `${MARKER} gives nothing away.`, hasSpoiler: false },
  sentiment: 'positive',
};
answer.aspects.acting = { quote: `${MARKER} acting`, label: 'positive' };
answer.aspects.plot = { quote: 'a quote that is not there', label: 'negative' };

const reply = (content: unknown) => ({
  model: 'llama3.1:8b-served',
  message: { content: JSON.stringify(content) },
  prompt_eval_count: 100,
  eval_count: 20,
});

type Chat = { messages: { content: string }[] };

let model: (res: ServerResponse, chat: Chat) => void;
let langfuse: (res: ServerResponse) => void;
let traces: { url: string; headers: IncomingHttpHeaders; body: string }[];

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

// Plays Ollama and Langfuse on one free port.
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    if (req.url === '/api/chat') return model(res, JSON.parse(body) as Chat);
    if (req.url === '/api/version') return json(res, 200, { version: '0.32.0' });
    traces.push({ url: req.url!, headers: req.headers, body });
    langfuse(res);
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
  traces = [];
  model = (res) => json(res, 200, reply(answer));
  langfuse = (res) => json(res, 200, {});
});

afterEach(() => {
  process.env = { ...saved };
  jest.restoreAllMocks();
});

const keys = () => ({
  LANGFUSE_PUBLIC_KEY: 'pk-lf-test',
  LANGFUSE_SECRET_KEY: 'sk-lf-test',
  // With a slash at the end, as it is often copied.
  LANGFUSE_BASE_URL: `${address()}/`,
});

/** A process of its own, with no proxy between it and the server of the test. */
function node(script: string, args: string[], env: NodeJS.ProcessEnv, cwd = root) {
  const all: NodeJS.ProcessEnv = { ...process.env, OLLAMA_BASE_URL: address(), ...env };
  // What the shell of a developer may hold.
  for (const name of Object.keys(all)) {
    if (!(name in env) && /^(https?_proxy|OTEL_.*|OLLAMA_MODEL|LLM_TIMEOUT_MS)$/i.test(name)) {
      delete all[name];
    }
  }
  const child = spawn(
    process.execPath,
    [require.resolve('ts-node/dist/bin.js'), '-T', script, ...args],
    { cwd, env: all },
  );
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise<{ code: number | null; out: string; err: string }>((resolve) =>
    child.on('close', (code) => resolve({ code, out, err })),
  );
}

async function analyze(names: string, env: Record<string, string> = keys(), limitMs?: number) {
  const args = [names, review, ...(limitMs ? [String(limitMs)] : [])];
  const { out, err } = await node(join(__dirname, 'tracing_child.ts'), args, env);
  expect(out).not.toBe('');
  const result = JSON.parse(out) as {
    outcomes: Record<string, unknown>[];
    analyzeMs: number;
    stopMs: number;
  };
  return { ...result, err };
}

interface OtlpAttribute {
  key: string;
  value: Record<string, unknown>;
}

interface OtlpSpan {
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  attributes: OtlpAttribute[];
  status: { code: number; message?: string };
  events: unknown[];
}

interface OtlpBody {
  resourceSpans: {
    resource: { attributes: OtlpAttribute[] };
    scopeSpans: { spans: OtlpSpan[] }[];
  }[];
}

const attributesOf = (list: OtlpAttribute[]) =>
  Object.fromEntries(
    list.map(({ key, value }) => {
      const [type, raw] = Object.entries(value)[0]!;
      return [key, type === 'intValue' ? Number(raw) : raw];
    }),
  );

const bodies = () => traces.map(({ body }) => JSON.parse(body) as OtlpBody);

const spans = () =>
  bodies()
    .flatMap((body) => body.resourceSpans)
    .flatMap((resource) => resource.scopeSpans)
    .flatMap((scope) => scope.spans)
    .map((span) => ({ ...span, attributes: attributesOf(span.attributes) }));

const roots = () => spans().filter((span) => !span.parentSpanId);
const childrenOf = (parent: { spanId: string }) =>
  spans().filter((span) => span.parentSpanId === parent.spanId);

const common = { 'langfuse.trace.name': 'review-analysis', 'langfuse.environment': 'server' };
const metadata = 'langfuse.observation.metadata';

describe('without the keys (E07-REQ-01)', () => {
  test.each([
    ['no key', {}],
    ['only the public key', { LANGFUSE_PUBLIC_KEY: 'pk-lf-test' }],
    ['only the secret key', { LANGFUSE_SECRET_KEY: 'sk-lf-test' }],
    ['blank keys', { LANGFUSE_PUBLIC_KEY: ' ', LANGFUSE_SECRET_KEY: ' ' }],
  ])('with %s nothing is sent', async (_what, some: Record<string, string>) => {
    const { outcomes, err } = await analyze('rules,llm-basic', {
      LANGFUSE_BASE_URL: address(),
      ...some,
    });
    expect(outcomes).toEqual([
      expect.objectContaining({ attempts: 1 }),
      expect.objectContaining({ attempts: 1, model: 'llama3.1:8b-served' }),
    ]);
    expect(traces).toEqual([]);
    expect(err).toBe('');
  });
});

describe('what is sent (E07-REQ-02)', () => {
  test('goes to the OTLP endpoint of Langfuse, with the keys in the header', async () => {
    await analyze('rules');
    expect(traces.map(({ url }) => url)).toEqual(['/api/public/otel/v1/traces']);
    expect(traces[0]!.headers).toMatchObject({
      authorization: `Basic ${Buffer.from('pk-lf-test:sk-lf-test').toString('base64')}`,
      'content-type': 'application/json',
      'x-langfuse-ingestion-version': '4',
    });
  });

  test('names the service, and no path or computer', async () => {
    await analyze('rules');
    const [resource] = bodies()[0]!.resourceSpans;
    expect(attributesOf(resource!.resource.attributes)).toEqual({
      'service.name': 'movie-reviews-api',
    });
    expect(traces[0]!.body).not.toContain(root);
    expect(traces[0]!.body).not.toContain(process.execPath);
  });

  test('is one span for an analysis by the rules', async () => {
    await analyze('rules');
    expect(spans()).toEqual([expect.objectContaining({ name: 'review-analysis' })]);
    expect(spans()[0]!.attributes).toEqual({
      ...common,
      'langfuse.observation.type': 'span',
      [`${metadata}.analyzer`]: 'rules',
      [`${metadata}.attempts`]: 1,
      [`${metadata}.rejected_quotes`]: 0,
    });
    expect(spans()[0]!.status.code).not.toBe(2);
  });

  test('is a trace per analysis with a child per model call, also after a retry', async () => {
    // The first call of each analysis gets an answer that is not accepted.
    model = (res, { messages }) => {
      const retried = messages.at(-1)!.content.startsWith('Your answer was not accepted');
      json(res, 200, reply(retried ? answer : { sentiment: MARKER }));
    };
    const { outcomes } = await analyze('llm-basic,llm-improved');
    expect(outcomes.map(({ attempts }) => attempts)).toEqual([2, 2]);

    expect(roots()).toHaveLength(2);
    expect(spans()).toHaveLength(6);
    expect(new Set(roots().map(({ traceId }) => traceId)).size).toBe(2);
    expect(roots().map(({ attributes }) => attributes[`${metadata}.analyzer`])).toEqual(
      expect.arrayContaining(['llm-basic', 'llm-improved']),
    );
    for (const parent of roots()) {
      const name = parent.attributes[`${metadata}.analyzer`];
      expect(parent.attributes).toEqual({
        ...common,
        'langfuse.observation.type': 'span',
        [`${metadata}.analyzer`]: name,
        [`${metadata}.prompt_version`]: promptVersionOf(
          createLlmAnalyzer(name as 'llm-basic' | 'llm-improved'),
        ),
        [`${metadata}.attempts`]: 2,
        [`${metadata}.rejected_quotes`]: 1,
      });
      const children = childrenOf(parent);
      expect(children).toHaveLength(2);
      for (const child of children) {
        expect(child.traceId).toBe(parent.traceId);
        expect(child.name).toBe('chat');
        expect(child.attributes).toEqual({
          ...common,
          'langfuse.observation.type': 'generation',
          'gen_ai.operation.name': 'chat',
          'gen_ai.request.model': 'llama3.1:8b',
          'gen_ai.response.model': 'llama3.1:8b-served',
          'gen_ai.usage.input_tokens': 100,
          'gen_ai.usage.output_tokens': 20,
        });
      }
    }
  });

  test('marks a failure with the error code only, and the tokens it cost', async () => {
    model = (res) => json(res, 200, { ...reply(answer), done_reason: 'length' });
    const { outcomes } = await analyze('llm-basic');
    expect(outcomes).toEqual([{ error: 'invalid_output' }]);

    const [parent] = roots();
    expect(parent!.status).toEqual({ code: 2, message: 'invalid_output' });
    expect(parent!.attributes[`${metadata}.error_code`]).toBe('invalid_output');
    expect(childrenOf(parent!)).toHaveLength(2);
    for (const child of childrenOf(parent!)) {
      expect(child.status).toEqual({ code: 2, message: 'invalid_output' });
      expect(child.attributes).toMatchObject({
        'gen_ai.usage.input_tokens': 100,
        'gen_ai.usage.output_tokens': 20,
      });
    }
  });
});

describe('no text leaves the computer (E07-REQ-03)', () => {
  const replies: [string, typeof model][] = [
    ['an accepted answer', (res) => json(res, 200, reply(answer))],
    ['an answer that is not accepted', (res) => json(res, 200, reply({ sentiment: MARKER }))],
    ['a server error that quotes the review', (res) => json(res, 500, { error: review })],
  ];

  test.each(replies)('after %s', async (_what, play) => {
    model = play;
    await analyze('llm-improved');
    expect(spans().length).toBeGreaterThan(1);
    expect(spans().flatMap(({ events }) => events)).toEqual([]);
    for (const { body } of traces) {
      expect(body).not.toContain(MARKER);
      expect(body).not.toContain('superb');
      expect(body).not.toContain('not accepted');
    }
  });
});

describe('a Langfuse that does not take the spans (E07-REQ-04)', () => {
  const plain = async () => (await analyze('llm-basic', {})).outcomes;
  const lines = (err: string) => err.split('\n').filter((line) => line !== '');

  test('refuses the keys: the same result, and one line without the keys', async () => {
    langfuse = (res) => json(res, 401, { message: 'Invalid credentials' });
    const { outcomes, err } = await analyze('llm-basic');
    expect(outcomes).toEqual(await plain());
    expect(lines(err)).toEqual([expect.stringMatching(/^Tracing: .*Langfuse.*401/)]);
    expect(err).not.toMatch(/sk-lf|pk-lf|Basic /);
  });

  test('is not there: the same result and one line', async () => {
    const gone = createServer();
    await new Promise<void>((resolve) => gone.listen(0, '127.0.0.1', resolve));
    const { port } = gone.address() as AddressInfo;
    await new Promise((resolve) => gone.close(resolve));
    const { outcomes, err } = await analyze('llm-basic', {
      ...keys(),
      LANGFUSE_BASE_URL: `http://127.0.0.1:${port}`,
    });
    expect(outcomes).toEqual(await plain());
    expect(lines(err)).toEqual([expect.stringMatching(/^Tracing: .*Langfuse/)]);
  });

  test('hangs: the analysis does not wait, and the flush has a time limit', async () => {
    langfuse = () => undefined;
    const { outcomes, analyzeMs, stopMs, err } = await analyze('rules,llm-basic', keys(), 200);
    expect(outcomes).toHaveLength(2);
    expect(analyzeMs).toBeLessThan(2000);
    expect(stopMs).toBeLessThan(2000);
    expect(lines(err)).toEqual([expect.stringMatching(/^Tracing: .*Langfuse/)]);
  });

  test('hangs: the process ends soon after the time limit', async () => {
    langfuse = () => undefined;
    const start = performance.now();
    await analyze('rules', keys(), 200);
    expect(performance.now() - start).toBeLessThan(15_000);
  }, 30_000);
});

test('headers meant for another OpenTelemetry backend are not sent to Langfuse', async () => {
  const env = { ...keys(), OTEL_EXPORTER_OTLP_HEADERS: 'x-other-key=secret' };
  await analyze('rules', env);
  expect(traces).not.toHaveLength(0);
  for (const { headers } of traces) expect(headers).not.toHaveProperty('x-other-key');
});

describe('npm run eval with the keys (E07-REQ-05)', () => {
  const folder = mkdtempSync(join(tmpdir(), 'eval-tracing-'));

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test('takes the keys from .env, marks its traces and sends them before it ends', async () => {
    const aspects = Object.fromEntries(
      ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
    );
    const expected = { aspects, hasSpoiler: false, sentiment: 'neutral', ratingMismatch: false };
    mkdirSync(join(folder, 'eval', 'dataset'), { recursive: true });
    writeFileSync(
      join(folder, 'eval', 'dataset', 'dev.json'),
      JSON.stringify([{ id: 'dev-01', rating: 3, text: review, expected }]),
    );
    writeFileSync(
      join(folder, '.env'),
      Object.entries(keys())
        .map(([name, value]) => `${name}=${value}\n`)
        .join(''),
    );
    // Without the blank values of jest.setup.ts, which would win over .env.
    const unset = Object.fromEntries(Object.keys(keys()).map((name) => [name, undefined]));

    const script = join(root, 'eval', 'run_eval.ts');
    const { out } = await node(script, ['--versions', 'rules'], unset, folder);

    expect(out).toContain('rules pass 1/1 dev-01: ok');
    // The warm-up call and the one review.
    expect(roots()).toHaveLength(2);
    for (const span of spans()) {
      expect(span.attributes['langfuse.environment']).toBe('evaluation');
    }
  });
});

describe('the wrappers', () => {
  test('leave the name, the prompt version and the call settings as they are', () => {
    const plain = createPromptAnalyzer('llm-improved', improvedPrompt, createLlmClient());
    const traced = createAnalyzer('llm-improved');
    expect(traced.name).toBe('llm-improved');
    expect(promptVersionOf(traced)).toBe(improvedPrompt.version);
    expect(callSettingsOf(traced)).toBe(callSettingsOf(plain));
    expect(promptVersionOf(createAnalyzer('rules'))).toBeNull();
    expect(callSettingsOf(createAnalyzer('rules'))).toBeNull();
  });

  test('without tracing give the same result and the same error', async () => {
    process.env.OLLAMA_BASE_URL = address();
    const plain = createPromptAnalyzer('llm-improved', improvedPrompt, createLlmClient());
    const traced = createAnalyzer('llm-improved');
    await expect(traced.analyze(review)).resolves.toEqual(await plain.analyze(review));
    model = (res) => json(res, 500, { error: 'down' });
    await expect(traced.analyze(review)).rejects.toMatchObject({
      code: 'unavailable',
      message: expect.stringContaining('answered 500'),
    });
  });
});

describe('startTracing', () => {
  const useKeys = () => Object.assign(process.env, keys());
  const warnings = () => jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const exporter = () => jest.spyOn(OTLPTraceExporter.prototype, 'export');

  test('logs a failure of the export once, however often it fails', async () => {
    useKeys();
    const warn = warnings();
    const send = exporter().mockImplementation((_spans, done) => done({ code: 1 }));
    const stop = startTracing('server');
    // More than one batch.
    const analyzer = createAnalyzer('rules');
    for (let at = 0; at < 600; at += 1) await analyzer.analyze(review);
    await stop();
    expect(send.mock.calls.length).toBeGreaterThan(1);
    expect(warn.mock.calls).toEqual([[expect.stringMatching(/^Tracing: /)]]);
  });

  test('stops waiting at the time limit', async () => {
    useKeys();
    const warn = warnings();
    exporter().mockImplementation(() => undefined);
    const stop = startTracing('server');
    await createAnalyzer('rules').analyze(review);
    await stop(50);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  test('with an address that cannot be read logs one line and traces nothing', async () => {
    useKeys();
    process.env.LANGFUSE_BASE_URL = 'not an address';
    const warn = warnings();
    const send = exporter();
    const stop = startTracing('evaluation');
    await createAnalyzer('rules').analyze(review);
    await stop();
    expect(send).not.toHaveBeenCalled();
    expect(warn.mock.calls).toEqual([[expect.stringContaining('LANGFUSE_BASE_URL')]]);
  });
});

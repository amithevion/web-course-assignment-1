import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { createAnalyzer } from '../../analyzers';
import { improvedPrompt } from '../../analyzers/prompts/improved';
import { createStubAnalyzer } from '../../analyzers/stub_analyzer';
import { ANALYZERS, ASPECTS } from '../../contracts/analysis';

const saved = { ...process.env };

afterEach(() => {
  process.env = { ...saved };
});

describe('createAnalyzer (E05-REQ-04, INV-1)', () => {
  test.each(ANALYZERS)('returns the %s analyzer by name', (name) => {
    expect(createAnalyzer(name).name).toBe(name);
  });

  test.each(ANALYZERS)('returns %s when REVIEW_ANALYZER names it', (name) => {
    process.env.REVIEW_ANALYZER = name;
    expect(createAnalyzer().name).toBe(name);
  });

  test('returns llm-improved when REVIEW_ANALYZER is not set or blank', () => {
    delete process.env.REVIEW_ANALYZER;
    expect(createAnalyzer().name).toBe('llm-improved');
    process.env.REVIEW_ANALYZER = '  ';
    expect(createAnalyzer().name).toBe('llm-improved');
  });

  test('uses the rules in the tests, from .env.test', () => {
    expect(createAnalyzer().name).toBe('rules');
  });
});

describe('the stand-in analyzer (E05-REQ-06)', () => {
  const silent = { label: 'not_mentioned', quote: null };

  test('finds nothing in a review, without calling a model', async () => {
    await expect(createStubAnalyzer('rules').analyze('Great acting, weak plot.')).resolves.toEqual({
      findings: {
        aspects: Object.fromEntries(ASPECTS.map((aspect) => [aspect, silent])),
        spoiler: { hasSpoiler: false, reason: '' },
        sentiment: 'neutral',
      },
      model: null,
      promptVersion: null,
      attempts: 1,
      rejectedQuotes: 0,
      promptTokens: 0,
      outputTokens: 0,
    });
  });
});

describe('the model versions with a server that plays Ollama (E05-REQ-13, E05-REQ-16, INV-1)', () => {
  const answer = {
    aspects: Object.fromEntries(
      ASPECTS.map((aspect) => [aspect, { quote: '', label: 'not_mentioned' }]),
    ),
    spoiler: { reason: '', hasSpoiler: false },
    sentiment: 'positive',
  };
  answer.aspects.acting = { quote: 'Great acting', label: 'positive' };
  let received: Record<string, unknown>[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push(JSON.parse(body) as Record<string, unknown>);
      res.end(
        JSON.stringify({ model: 'llama3.1:8b', message: { content: JSON.stringify(answer) } }),
      );
    });
  });
  const useServer = () => {
    received = [];
    process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };

  beforeAll((done) => {
    server.listen(0, '127.0.0.1', done);
  });

  afterAll((done) => {
    server.closeAllConnections();
    server.close(done);
  });

  test('llm-basic analyses a review through the Ollama client', async () => {
    useServer();
    await expect(createAnalyzer('llm-basic').analyze('Great acting!')).resolves.toMatchObject({
      findings: { aspects: { acting: { label: 'positive', quote: 'Great acting' } } },
      model: 'llama3.1:8b',
      promptVersion: expect.stringMatching(/^basic-[0-9a-f]{8}$/),
      attempts: 1,
    });
  });

  test('llm-improved sends the improved prompt, and all else as llm-basic', async () => {
    useServer();
    await createAnalyzer('llm-basic').analyze('Great acting!');
    await expect(createAnalyzer('llm-improved').analyze('Great acting!')).resolves.toMatchObject({
      findings: { aspects: { acting: { label: 'positive', quote: 'Great acting' } } },
      promptVersion: improvedPrompt.version,
      attempts: 1,
      rejectedQuotes: 0,
    });
    const [basic, improved] = received;
    expect(improved).toEqual({ ...basic, messages: improvedPrompt.messages('Great acting!') });
  });
});

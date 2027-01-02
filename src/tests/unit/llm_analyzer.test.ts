import { z } from 'zod';
import { createAnalyzer } from '../../analyzers';
import {
  callSettingsOf,
  createPromptAnalyzer,
  promptVersionOf,
} from '../../analyzers/llm_analyzer';
import { Prompt } from '../../analyzers/prompts/prompt';
import {
  AnalyzerError,
  Aspect,
  ASPECTS,
  Findings,
  LlmClient,
  LlmRequest,
} from '../../contracts/analysis';
import { findingsSchema, ModelAnswer } from '../../schemas/analysis_schemas';

const text = 'The acting was superb, but the plot dragged.';

const prompt: Prompt = {
  version: 'test-1',
  messages: (review) => [
    { role: 'system', content: 'Analyse.' },
    { role: 'user', content: review },
  ],
};

function answer(aspects: Partial<ModelAnswer['aspects']> = {}): ModelAnswer {
  const silent = { quote: '', label: 'not_mentioned' as const };
  return {
    aspects: {
      ...(Object.fromEntries(ASPECTS.map((aspect) => [aspect, silent])) as ModelAnswer['aspects']),
      ...aspects,
    },
    spoiler: { reason: 'No plot detail is given away.', hasSpoiler: false },
    sentiment: 'mixed',
  };
}

const silentFindings = Object.fromEntries(
  ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
) as Findings['aspects'];

/** Gives the answers in order; an error is thrown instead. */
function analyze(...answers: unknown[]) {
  const requests: LlmRequest[] = [];
  const client: LlmClient = {
    async generateJson(request) {
      const json = answers[requests.push(request) - 1];
      if (json instanceof Error) throw json;
      return { json, model: 'test-model', promptTokens: 100, outputTokens: 20 };
    },
  };
  const run = createPromptAnalyzer('llm-basic', prompt, client).analyze(text);
  return { run, requests };
}

const noQuote = answer({ acting: { quote: ' ', label: 'positive' } });
const cutOff = new AnalyzerError(
  'invalid_output',
  'The answer was cut off after 800 tokens.',
  70,
  800,
);
const down = new AnalyzerError('unavailable', 'No answer.');

describe('the model call (E05-REQ-13)', () => {
  test('is one call with the prompt, the schema of the answer and 800 tokens', async () => {
    const { run, requests } = analyze(answer());
    await run;
    expect(requests).toEqual([
      { messages: prompt.messages(text), schema: z.toJSONSchema(findingsSchema), maxTokens: 800 },
    ]);
  });

  test('gives the findings with the model, the prompt version and the counts', async () => {
    const { run } = analyze(answer({ acting: { quote: 'acting was superb', label: 'positive' } }));
    const findings: Findings = {
      aspects: { ...silentFindings, acting: { label: 'positive', quote: 'acting was superb' } },
      spoiler: { hasSpoiler: false, reason: 'No plot detail is given away.' },
      sentiment: 'mixed',
    };
    await expect(run).resolves.toEqual({
      findings,
      beforeQuoteCheck: findings,
      model: 'test-model',
      promptVersion: 'test-1',
      attempts: 1,
      rejectedQuotes: 0,
      promptTokens: 100,
      outputTokens: 20,
    });
  });
});

describe('one retry (E05-REQ-14)', () => {
  test('sends the earlier answer and the validation error, and adds up the tokens', async () => {
    const { run, requests } = analyze(noQuote, answer());
    await expect(run).resolves.toMatchObject({
      attempts: 2,
      promptTokens: 200,
      outputTokens: 40,
    });
    expect(requests).toHaveLength(2);
    expect(requests[1]!.messages.slice(0, -1)).toEqual([
      ...prompt.messages(text),
      { role: 'assistant', content: JSON.stringify(noQuote) },
    ]);
    const last = requests[1]!.messages.at(-1)!;
    expect(last.role).toBe('user');
    expect(last.content).toContain('A mentioned aspect needs a quote from the review.');
    expect(last.content).toContain('aspects.acting.quote');
  });

  test('sends only the error when the answer could not be read', async () => {
    const { run, requests } = analyze(cutOff, answer());
    await expect(run).resolves.toMatchObject({
      attempts: 2,
      promptTokens: 170,
      outputTokens: 820,
    });
    expect(requests[1]!.messages.map(({ role }) => role)).toEqual(['system', 'user', 'user']);
    expect(requests[1]!.messages.at(-1)!.content).toContain(cutOff.message);
  });

  test.each([
    ['two answers that do not validate', [noQuote, { sentiment: 'great' }], 200, 40],
    ['an unreadable answer twice', [cutOff, cutOff], 140, 1600],
    ['an invalid answer and an unreadable one', [noQuote, cutOff], 170, 820],
  ])(
    'rejects with invalid_output after %s, with the tokens of both',
    async (_case, answers, promptTokens, outputTokens) => {
      const { run, requests } = analyze(...answers, answer());
      await expect(run).rejects.toBeInstanceOf(AnalyzerError);
      await expect(run).rejects.toMatchObject({
        code: 'invalid_output',
        promptTokens,
        outputTokens,
        attempts: 2,
      });
      expect(requests).toHaveLength(2);
    },
  );

  test.each([
    ['at once', [down], 1, 0],
    ['on the retry', [noQuote, down], 2, 100],
  ])('does not retry a model that is down %s', async (_case, answers, calls, promptTokens) => {
    const { run, requests } = analyze(...answers, answer());
    await expect(run).rejects.toBeInstanceOf(AnalyzerError);
    await expect(run).rejects.toMatchObject({
      code: 'unavailable',
      message: down.message,
      promptTokens,
      attempts: calls,
    });
    expect(requests).toHaveLength(calls);
  });

  test('passes on an error that is not about the model', async () => {
    const bug = new TypeError('Not a function.');
    const { run, requests } = analyze(bug, answer());
    await expect(run).rejects.toBe(bug);
    expect(requests).toHaveLength(1);
  });
});

describe('the quote check (E05-REQ-15, INV-2)', () => {
  const check = (aspects: Partial<Record<Aspect, ModelAnswer['aspects'][Aspect]>>) =>
    analyze(answer(aspects)).run;

  test('drops an unsupported quote with its aspect, and counts it', async () => {
    const run = await check({
      acting: { quote: 'The acting was superb', label: 'positive' },
      plot: { quote: 'the story was boring', label: 'negative' },
      music: { quote: '"..."', label: 'positive' },
    });
    expect(run.rejectedQuotes).toBe(2);
    expect(run.findings.aspects).toEqual({
      ...silentFindings,
      acting: { label: 'positive', quote: 'The acting was superb' },
    });
    expect(run.beforeQuoteCheck!.aspects).toMatchObject({
      plot: { label: 'negative', quote: 'the story was boring' },
      music: { label: 'positive', quote: '"..."' },
    });
  });

  test('stores a quote without the marks and the ellipsis around it', async () => {
    const run = await check({ plot: { quote: '“...the plot dragged.”', label: 'negative' } });
    expect(run.findings.aspects.plot.quote).toBe('the plot dragged.');
    expect(run.rejectedQuotes).toBe(0);
  });

  test('gives a silent aspect no quote, without counting one', async () => {
    const run = await check({ music: { quote: 'not in the text', label: 'not_mentioned' } });
    expect(run.findings.aspects).toEqual(silentFindings);
    expect(run.beforeQuoteCheck!.aspects).toEqual(silentFindings);
    expect(run.rejectedQuotes).toBe(0);
  });
});

describe('the prompt version before a run (E05-REQ-23)', () => {
  test('is the one that the runs of the analyzer report', async () => {
    const client: LlmClient = {
      async generateJson() {
        return { json: answer(), model: 'test-model', promptTokens: 1, outputTokens: 1 };
      },
    };
    const analyzer = createPromptAnalyzer('llm-basic', prompt, client);
    expect(promptVersionOf(analyzer)).toBe('test-1');
    await expect(analyzer.analyze(text)).resolves.toMatchObject({ promptVersion: 'test-1' });
  });

  test('differs between the two model versions, and the rules have none', () => {
    expect(promptVersionOf(createAnalyzer('llm-basic'))).toMatch(/^basic-[0-9a-f]{8}$/);
    expect(promptVersionOf(createAnalyzer('llm-improved'))).toMatch(/^improved-[0-9a-f]{8}$/);
    expect(promptVersionOf(createAnalyzer('rules'))).toBeNull();
  });
});

describe('the call settings of an analyzer (E05-REQ-23)', () => {
  /** A client that says how it would send a request; `temperature` stands for any option. */
  function client(temperature: number) {
    const described: unknown[] = [];
    return {
      described,
      requestSettings(schema: object, maxTokens: number) {
        described.push({ schema, maxTokens });
        return { format: schema, options: { temperature, num_predict: maxTokens } };
      },
      async generateJson(request: LlmRequest) {
        expect(described).toEqual([{ schema: request.schema, maxTokens: request.maxTokens }]);
        return { json: answer(), model: 'test-model', promptTokens: 1, outputTokens: 1 };
      },
    };
  }
  const settingsWith = (temperature: number) =>
    callSettingsOf(createPromptAnalyzer('llm-basic', prompt, client(temperature)));

  test('are a hash of what the client sends with the schema and the token limit', async () => {
    const analyzer = createPromptAnalyzer('llm-basic', prompt, client(0));
    await analyzer.analyze(text);
    expect(callSettingsOf(analyzer)).toMatch(/^[0-9a-f]{12}$/);
    expect(settingsWith(0)).toBe(callSettingsOf(analyzer));
    expect(settingsWith(0.5)).not.toBe(callSettingsOf(analyzer));
  });

  test('are the same for both model versions, and the rules have none', () => {
    expect(callSettingsOf(createAnalyzer('llm-basic'))).toBe(
      callSettingsOf(createAnalyzer('llm-improved')),
    );
    expect(callSettingsOf(createAnalyzer('rules'))).toBeNull();
  });
});

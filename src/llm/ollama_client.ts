import { z } from 'zod';
import { AnalyzerError, LlmClient } from '../contracts/analysis';

/** The model without OLLAMA_MODEL: the committed results are measured with it. */
export const DEFAULT_MODEL = 'llama3.1:8b';

const answerSchema = z.object({
  model: z.string(),
  message: z.object({ content: z.string() }),
  done_reason: z.string().nullish(),
  prompt_eval_count: z.number().default(0),
  eval_count: z.number().default(0),
});

const versionSchema = z.object({ version: z.string() });
const tagsSchema = z.object({
  models: z.array(z.object({ name: z.string(), digest: z.string() })),
});

const unavailable = (message: string) => new AnalyzerError('unavailable', message);

/** undefined when the text is not JSON: no JSON text parses to undefined. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const ollamaBaseUrl = () =>
  (process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const configuredModel = () => process.env.OLLAMA_MODEL?.trim() || DEFAULT_MODEL;
const configuredTimeout = () => Number(process.env.LLM_TIMEOUT_MS?.trim() || 240_000);

/** All that a request holds besides the model and the messages. */
const requestSettings = (schema: object, maxTokens: number) => ({
  stream: false,
  format: schema,
  options: { temperature: 0, num_ctx: 8192, num_predict: maxTokens },
});

/** The body of a successful answer; `unavailable` on anything else. */
async function send(url: string, timeoutMs: number, init: RequestInit = {}): Promise<string> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    text = await response.text();
  } catch (error) {
    // fetch says only "fetch failed"; the cause says why, such as ECONNREFUSED.
    const { message, cause } = error as Error & { cause?: { code?: string } };
    throw unavailable(`No answer from ${url}: ${cause?.code ?? message}`);
  }
  if (!response.ok) {
    throw unavailable(`${url} answered ${response.status}: ${text.slice(0, 500)}`);
  }
  return text;
}

async function ask<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const url = `${ollamaBaseUrl()}${path}`;
  const text = await send(url, 30_000);
  const answer = schema.safeParse(parseJson(text));
  if (!answer.success) {
    throw unavailable(`${url} sent what is not an Ollama answer: ${text.slice(0, 500)}`);
  }
  return answer.data;
}

/** Which model answers, for the record of an evaluation. The digest is null when it is not there. */
export async function describeOllamaModel(model = configuredModel()) {
  const [{ version }, { models }] = await Promise.all([
    ask('/api/version', versionSchema),
    ask('/api/tags', tagsSchema),
  ]);
  const listed = models.find(({ name }) => name === model || name === `${model}:latest`);
  const digest = listed?.digest ?? null;
  return { model, digest, serverVersion: version, timeoutMs: configuredTimeout() };
}

export function createOllamaClient(): LlmClient & {
  requestSettings: typeof requestSettings;
} {
  const url = `${ollamaBaseUrl()}/api/chat`;
  const model = configuredModel();
  const timeoutMs = configuredTimeout();

  return {
    model,
    requestSettings,
    async generateJson({ messages, schema, maxTokens }) {
      const text = await send(url, timeoutMs, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages, ...requestSettings(schema, maxTokens) }),
      });
      const answer = answerSchema.safeParse(parseJson(text));
      if (!answer.success) {
        throw unavailable(`${url} sent what is not an Ollama answer: ${text.slice(0, 500)}`);
      }
      const { message, done_reason, prompt_eval_count, eval_count } = answer.data;
      const broken = (problem: string) =>
        new AnalyzerError('invalid_output', problem, prompt_eval_count, eval_count);
      if (done_reason === 'length') {
        throw broken(`The answer was cut off after ${maxTokens} tokens.`);
      }
      const json = parseJson(message.content);
      if (json === undefined) throw broken('The answer is not JSON.');
      return {
        json,
        model: answer.data.model,
        promptTokens: prompt_eval_count,
        outputTokens: eval_count,
      };
    },
  };
}

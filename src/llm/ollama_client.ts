import { z } from 'zod';
import { AnalyzerError, LlmClient } from '../contracts/analysis';

const answerSchema = z.object({
  model: z.string(),
  message: z.object({ content: z.string() }),
  done_reason: z.string().nullish(),
  prompt_eval_count: z.number().default(0),
  eval_count: z.number().default(0),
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

export function createOllamaClient(): LlmClient {
  const baseUrl = process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434';
  const url = `${baseUrl.replace(/\/+$/, '')}/api/chat`;
  const model = process.env.OLLAMA_MODEL?.trim() || 'llama3.1:8b';
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS?.trim() || 240_000);

  async function post(body: object): Promise<string> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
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

  return {
    async generateJson({ messages, schema, maxTokens }) {
      const text = await post({
        model,
        messages,
        stream: false,
        format: schema,
        options: { temperature: 0, num_ctx: 8192, num_predict: maxTokens },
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

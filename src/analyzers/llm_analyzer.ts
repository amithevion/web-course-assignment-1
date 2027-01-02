import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  AnalyzerError,
  AnalyzerName,
  ASPECTS,
  Findings,
  LlmClient,
  LlmRequest,
  ReviewAnalyzer,
} from '../contracts/analysis';
import { createLlmClient } from '../llm';
import { findingsSchema, ModelAnswer } from '../schemas/analysis_schemas';
import { tracedClient } from '../tracing/spans';
import { groundedQuote } from './grounding';
import { basicPrompt } from './prompts/basic';
import { improvedPrompt } from './prompts/improved';
import { Prompt } from './prompts/prompt';

const MAX_TOKENS = 800;
const schema = z.toJSONSchema(findingsSchema);

function toFindings({ aspects, spoiler, sentiment }: ModelAnswer): Findings {
  return {
    aspects: Object.fromEntries(
      ASPECTS.map((aspect) => {
        const { label, quote } = aspects[aspect];
        return [aspect, { label, quote: label === 'not_mentioned' ? null : quote }];
      }),
    ) as Findings['aspects'],
    spoiler,
    sentiment,
  };
}

function checkQuotes(findings: Findings, review: string) {
  let rejectedQuotes = 0;
  const aspects = { ...findings.aspects };
  for (const aspect of ASPECTS) {
    const { label, quote } = aspects[aspect];
    if (quote === null) continue;
    const grounded = groundedQuote(quote, review);
    if (grounded === null) rejectedQuotes += 1;
    aspects[aspect] = grounded
      ? { label, quote: grounded }
      : { label: 'not_mentioned', quote: null };
  }
  return { findings: { ...findings, aspects }, rejectedQuotes };
}

const retryMessage = (problem: string) =>
  `Your answer was not accepted:\n${problem}\nAnswer again with one complete JSON object that follows the rules, with short quotes.`;

/** A client that can say how it sends a request, besides the model and the messages. */
type Client = LlmClient & { requestSettings?(schema: object, maxTokens: number): object };

/** A hash of how the model is called besides the prompt: any change of it changes it. */
function hashCallSettings(client: Client): string {
  const request = client.requestSettings?.(schema, MAX_TOKENS) ?? [schema, MAX_TOKENS];
  return createHash('sha256')
    .update(JSON.stringify([request, retryMessage('')]))
    .digest('hex')
    .slice(0, 12);
}

/** An analyzer that can say how it calls the model before it runs. */
export type PromptAnalyzer = ReviewAnalyzer & {
  readonly promptVersion: string;
  readonly callSettings: string;
};

// null for an analyzer without a model, such as the rules.
export const promptVersionOf = (analyzer: ReviewAnalyzer): string | null =>
  (analyzer as Partial<PromptAnalyzer>).promptVersion ?? null;
export const callSettingsOf = (analyzer: ReviewAnalyzer): string | null =>
  (analyzer as Partial<PromptAnalyzer>).callSettings ?? null;

export function createPromptAnalyzer(
  name: AnalyzerName,
  prompt: Prompt,
  client: Client,
): PromptAnalyzer {
  return {
    name,
    promptVersion: prompt.version,
    callSettings: hashCallSettings(client),
    async analyze(text) {
      let messages: LlmRequest['messages'] = prompt.messages(text);
      let promptTokens = 0;
      let outputTokens = 0;
      for (let attempts = 1; ; attempts += 1) {
        let problem: string;
        let earlier: unknown;
        try {
          const response = await client.generateJson({ messages, schema, maxTokens: MAX_TOKENS });
          promptTokens += response.promptTokens;
          outputTokens += response.outputTokens;
          const answer = findingsSchema.safeParse(response.json);
          if (answer.success) {
            const beforeQuoteCheck = toFindings(answer.data);
            return {
              ...checkQuotes(beforeQuoteCheck, text),
              beforeQuoteCheck,
              model: response.model,
              promptVersion: prompt.version,
              attempts,
              promptTokens,
              outputTokens,
            };
          }
          problem = z.prettifyError(answer.error);
          earlier = response.json;
        } catch (error) {
          if (!(error instanceof AnalyzerError)) throw error;
          promptTokens += error.promptTokens;
          outputTokens += error.outputTokens;
          if (error.code === 'unavailable') {
            throw new AnalyzerError(
              error.code,
              error.message,
              promptTokens,
              outputTokens,
              attempts,
            );
          }
          problem = error.message;
        }
        if (attempts === 2) {
          throw new AnalyzerError('invalid_output', problem, promptTokens, outputTokens, attempts);
        }
        if (earlier !== undefined) {
          messages = [...messages, { role: 'assistant', content: JSON.stringify(earlier) }];
        }
        messages = [...messages, { role: 'user', content: retryMessage(problem) }];
      }
    },
  };
}

const prompts = { 'llm-basic': basicPrompt, 'llm-improved': improvedPrompt };

export const createLlmAnalyzer = (name: keyof typeof prompts): ReviewAnalyzer =>
  createPromptAnalyzer(name, prompts[name], tracedClient(createLlmClient()));

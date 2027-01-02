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
import { groundedQuote } from './grounding';
import { basicPrompt } from './prompts/basic';
import { Prompt } from './prompts/prompt';
import { createStubAnalyzer } from './stub_analyzer';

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

export function createPromptAnalyzer(
  name: AnalyzerName,
  prompt: Prompt,
  client: LlmClient,
): ReviewAnalyzer {
  return {
    name,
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
            throw new AnalyzerError(error.code, error.message, promptTokens, outputTokens);
          }
          problem = error.message;
        }
        if (attempts === 2) {
          throw new AnalyzerError('invalid_output', problem, promptTokens, outputTokens);
        }
        if (earlier !== undefined) {
          messages = [...messages, { role: 'assistant', content: JSON.stringify(earlier) }];
        }
        messages = [...messages, { role: 'user', content: retryMessage(problem) }];
      }
    },
  };
}

export const createLlmAnalyzer = (name: Exclude<AnalyzerName, 'rules'>): ReviewAnalyzer =>
  name === 'llm-basic'
    ? createPromptAnalyzer(name, basicPrompt, createLlmClient())
    : // The improved prompt is not written yet.
      createStubAnalyzer(name);

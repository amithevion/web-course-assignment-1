import { Attributes, Span, SpanStatusCode, trace } from '@opentelemetry/api';
import { AnalyzerError, LlmClient, ReviewAnalyzer } from '../contracts/analysis';

// No span holds a text of a review, a prompt, an answer or an error message: a trace leaves
// the computer. Without startTracing, the API package makes these spans do nothing.

const METADATA = 'langfuse.observation.metadata';

/** Runs `work` in a span. Of a failure, only the code is recorded. */
function inSpan<T>(name: string, attributes: Attributes, work: (span: Span) => Promise<T>) {
  return trace.getTracer('review-analysis').startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await work(span);
    } catch (error) {
      const code = error instanceof AnalyzerError ? error.code : 'unexpected';
      span.setAttribute(`${METADATA}.error_code`, code);
      span.setStatus({ code: SpanStatusCode.ERROR, message: code });
      throw error;
    } finally {
      span.end();
    }
  });
}

const usage = (inputTokens: number, outputTokens: number) => ({
  'gen_ai.usage.input_tokens': inputTokens,
  'gen_ai.usage.output_tokens': outputTokens,
});

/** One span for each model call. */
export function tracedClient<T extends LlmClient>(client: T): T {
  const attributes: Attributes = {
    'langfuse.observation.type': 'generation',
    'gen_ai.operation.name': 'chat',
    ...(client.model && { 'gen_ai.request.model': client.model }),
  };
  return {
    ...client,
    generateJson: (request) =>
      inSpan('chat', attributes, async (span) => {
        try {
          const response = await client.generateJson(request);
          span.setAttributes({
            'gen_ai.response.model': response.model,
            ...usage(response.promptTokens, response.outputTokens),
          });
          return response;
        } catch (error) {
          if (error instanceof AnalyzerError) {
            span.setAttributes(usage(error.promptTokens, error.outputTokens));
          }
          throw error;
        }
      }),
  };
}

/** One span for each analysis: the root of its trace. */
export function tracedAnalyzer(
  analyzer: ReviewAnalyzer,
  promptVersion: string | null,
): ReviewAnalyzer {
  const attributes: Attributes = {
    'langfuse.observation.type': 'span',
    [`${METADATA}.analyzer`]: analyzer.name,
    ...(promptVersion && { [`${METADATA}.prompt_version`]: promptVersion }),
  };
  return {
    // Keeps what else the analyzer says about itself, such as its call settings.
    ...analyzer,
    analyze: (text) =>
      inSpan('review-analysis', attributes, async (span) => {
        const run = await analyzer.analyze(text);
        span.setAttributes({
          [`${METADATA}.attempts`]: run.attempts,
          [`${METADATA}.rejected_quotes`]: run.rejectedQuotes,
        });
        return run;
      }),
  };
}

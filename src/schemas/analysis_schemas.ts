import { z } from 'zod';
import '../common/openapi_extend';
import { ANALYZERS, ASPECT_LABELS, ASPECTS, Aspect, SENTIMENTS } from '../contracts/analysis';

const perAspect = <T>(schema: T) =>
  Object.fromEntries(ASPECTS.map((aspect) => [aspect, schema])) as Record<Aspect, T>;

// The model writes the fields in this order: the evidence comes before the verdict.
// No length limits: they make constrained decoding slow.
const aspectAnswerSchema = z
  .object({ quote: z.string(), label: z.enum(ASPECT_LABELS) })
  // JSON Schema cannot carry this rule, so only the validation of the answer checks it.
  .refine((aspect) => aspect.label === 'not_mentioned' || aspect.quote.trim() !== '', {
    error: 'A mentioned aspect needs a quote from the review.',
    path: ['quote'],
  });

// The model answer and the stored analysis share this rule.
const spoilerSchema = z
  .object({ reason: z.string(), hasSpoiler: z.boolean() })
  .refine((spoiler) => !spoiler.hasSpoiler || spoiler.reason.trim() !== '', {
    error: 'A spoiler needs a reason.',
    path: ['reason'],
  });

/** The answer of the model as it arrives, with `""` as the quote of a silent aspect. */
export const findingsSchema = z.object({
  aspects: z.object(perAspect(aspectAnswerSchema)),
  spoiler: spoilerSchema,
  sentiment: z.enum(SENTIMENTS),
});

export type ModelAnswer = z.output<typeof findingsSchema>;

const aspectResultSchema = z
  .object({
    label: z.enum(ASPECT_LABELS),
    quote: z.string().min(1).nullable().openapi({
      description: 'The words of the review that support the label; null when not mentioned.',
    }),
  })
  .refine(
    ({ label, quote }) => (label === 'not_mentioned' ? quote === null : Boolean(quote?.trim())),
    { error: 'A mentioned aspect has a quote, and only a mentioned one.', path: ['quote'] },
  );

const doneAnalysisSchema = z.object({
  status: z.literal('done'),
  aspects: z.object(perAspect(aspectResultSchema)),
  spoiler: spoilerSchema,
  sentiment: z.enum(SENTIMENTS),
  ratingMismatch: z
    .boolean()
    .openapi({ description: 'The numeric rating contradicts the sentiment of the text.' }),
  analyzer: z.enum(ANALYZERS),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  analyzedAt: z.string(),
});

/** The analysis of a review, as it is stored and sent. */
export const analysisSchema = z
  .discriminatedUnion('status', [
    z.object({ status: z.literal('pending') }),
    doneAnalysisSchema,
    z.object({ status: z.literal('failed'), error: z.enum(['unavailable', 'invalid_output']) }),
  ])
  .openapi('ReviewAnalysis', { description: 'The automatic analysis of the review text.' });

const aspectCountsSchema = z.object({
  positive: z.number().int(),
  negative: z.number().int(),
  mixed: z.number().int(),
});

export const aspectSummarySchema = z
  .object({
    analyzedReviews: z
      .number()
      .int()
      .openapi({ description: 'The reviews with a finished analysis; only they are counted.' }),
    totalReviews: z.number().int(),
    aspects: z.object(perAspect(aspectCountsSchema)),
  })
  .openapi('AspectSummary');

export type ReviewAnalysis = z.output<typeof analysisSchema>;
export type AspectSummary = z.output<typeof aspectSummarySchema>;

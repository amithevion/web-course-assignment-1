import { z } from 'zod';
import '../common/openapi_extend';
import { ASPECT_LABELS, ASPECTS, Aspect, SENTIMENTS } from '../contracts/analysis';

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

/** The answer of the model as it arrives, with `""` as the quote of a silent aspect. */
export const findingsSchema = z.object({
  aspects: z.object(perAspect(aspectAnswerSchema)),
  spoiler: z.object({ reason: z.string(), hasSpoiler: z.boolean() }),
  sentiment: z.enum(SENTIMENTS),
});

export type ModelAnswer = z.output<typeof findingsSchema>;

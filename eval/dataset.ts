import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { groundedQuote } from '../src/analyzers/grounding';
import { Aspect, ASPECT_LABELS, ASPECTS, SENTIMENTS } from '../src/contracts/analysis';
import { LabelledReview } from './types';

const aspect = z
  .object({ label: z.enum(ASPECT_LABELS), quote: z.string().nullable() })
  .refine(({ label, quote }) => (label === 'not_mentioned') === (quote === null), {
    error: 'A mentioned aspect has a quote, and only a mentioned one.',
    path: ['quote'],
  });

const review = z
  .object({
    id: z.string().min(1),
    rating: z.number().int().min(1).max(5),
    text: z.string().min(1),
    expected: z.object({
      aspects: z.object(
        Object.fromEntries(ASPECTS.map((name) => [name, aspect])) as Record<Aspect, typeof aspect>,
      ),
      hasSpoiler: z.boolean(),
      sentiment: z.enum(SENTIMENTS),
      ratingMismatch: z.boolean(),
    }),
  })
  .superRefine(({ id, text, expected }, context) => {
    for (const name of ASPECTS) {
      const { quote } = expected.aspects[name];
      if (quote !== null && groundedQuote(quote, text) === null) {
        context.addIssue({
          code: 'custom',
          message: `${id}: the quote of ${name} is not in the text.`,
        });
      }
    }
  });

const dataset = z
  .array(review)
  .min(1)
  .superRefine((cases, context) => {
    const ids = cases.map(({ id }) => id);
    const twice = ids.find((id, at) => ids.indexOf(id) !== at);
    if (twice !== undefined) {
      context.addIssue({ code: 'custom', message: `Two cases have the id ${twice}.` });
    }
  });

/** The hash is of the cases, not of the bytes: a new layout does not throw away saved runs. */
export function loadDataset(file: string): { cases: LabelledReview[]; hash: string } {
  if (!existsSync(file)) throw new Error(`The dataset ${file} does not exist.`);
  let cases: LabelledReview[];
  try {
    // Notepad on Windows may put a byte order mark first.
    cases = dataset.parse(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
  } catch (error) {
    const problem = error instanceof z.ZodError ? z.prettifyError(error) : (error as Error).message;
    throw new Error(`The dataset ${file} is not valid:\n${problem}`, { cause: error });
  }
  return { cases, hash: createHash('sha256').update(JSON.stringify(cases)).digest('hex') };
}

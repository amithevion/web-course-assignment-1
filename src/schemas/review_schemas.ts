import { z } from 'zod';
import '../common/openapi_extend';
import { idField } from '../common/object_id';

export const MAX_TEXT_LENGTH = 2000;

const RATING_MESSAGE = 'Rating must be a whole number from 1 to 5.';
const TEXT_MESSAGE = `Text must be 1 to ${MAX_TEXT_LENGTH} characters.`;

const ratingSchema = z
  .number({ error: RATING_MESSAGE })
  .int({ error: RATING_MESSAGE })
  .min(1, { error: RATING_MESSAGE })
  .max(5, { error: RATING_MESSAGE })
  .openapi({ description: 'Whole number from 1 to 5.', example: 4 });

const textSchema = z
  .string({ error: TEXT_MESSAGE })
  .trim()
  .min(1, { error: TEXT_MESSAGE })
  .max(MAX_TEXT_LENGTH, { error: TEXT_MESSAGE })
  .openapi({
    description: `1 to ${MAX_TEXT_LENGTH} characters.`,
    example: 'Smart, patient and moving.',
  });

export const createReviewBodySchema = z
  .object({ movie: idField('movie'), rating: ratingSchema, text: textSchema })
  .openapi('CreateReviewRequest', {
    example: { movie: '665f1c2e8a3b4c5d6e7f8092', rating: 4, text: 'Smart, patient and moving.' },
  });

export const updateReviewBodySchema = z
  .object({ rating: ratingSchema.optional(), text: textSchema.optional() })
  .refine((body) => body.rating !== undefined || body.text !== undefined, {
    error: 'Send at least one of rating or text.',
  })
  .openapi('UpdateReviewRequest', { example: { rating: 5 } });

/** The filters of `GET /reviews`: `?movie=<id>` and `?user=<id>` (01 B s41-42). */
export const listReviewsQuerySchema = z.object({
  movie: idField('movie').optional().openapi({ description: 'Only the reviews of this movie.' }),
  user: idField('user').optional().openapi({ description: 'Only the reviews by this user.' }),
});

export type CreateReviewBody = z.output<typeof createReviewBodySchema>;
export type UpdateReviewBody = z.output<typeof updateReviewBodySchema>;

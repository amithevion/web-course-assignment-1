// Zod schemas that describe the stored documents the API sends, for OpenAPI. Pair contract
// section 3.2. A change here needs both partners' OK.
import { z } from 'zod';
import '../common/openapi_extend';
import { GENRES } from './dto';

const idExample = '665f1c2e8a3b4c5d6e7f8091';
const dateExample = '2026-12-17T09:30:00.000Z';

/** The body of every error answer: `sendError` in `src/common/send_error.ts`. */
export const ErrorResponseSchema = z
  .object({
    status: z.literal('fail'),
    message: z.string(),
  })
  .openapi('ErrorResponse', {
    example: { status: 'fail', message: 'Rating must be a whole number from 1 to 5.' },
  });

/** A user document without `password` and `refresh_tokens`, which never leave (INV-8). */
export const UserSchema = z
  .object({
    _id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(['user', 'admin']),
    createdAt: z.string(),
    updatedAt: z.string(),
    __v: z.number().int(),
  })
  .openapi('User', {
    example: {
      _id: idExample,
      name: 'Dana Levi',
      email: 'dana@example.com',
      role: 'user',
      createdAt: dateExample,
      updatedAt: dateExample,
      __v: 0,
    },
  });

/** A movie document as stored (Half B's routes send it). `averageRating` is null until a review exists. */
export const MovieSchema = z
  .object({
    _id: z.string(),
    title: z.string(),
    releaseYear: z.number().int(),
    genres: z.array(z.enum(GENRES)),
    director: z.string(),
    actors: z.array(z.string()),
    description: z.string(),
    createdBy: z.string().openapi({ description: 'The id of the user who added the movie.' }),
    ratingCount: z.number().int().openapi({ description: 'The number of reviews.' }),
    ratingSum: z.number().int(),
    averageRating: z
      .number()
      .nullable()
      .openapi({ description: 'ratingSum / ratingCount; null when there are no reviews.' }),
    createdAt: z.string(),
    updatedAt: z.string(),
    __v: z.number().int(),
  })
  .openapi('Movie', {
    example: {
      _id: idExample,
      title: 'Arrival',
      releaseYear: 2016,
      genres: ['Drama', 'Sci-Fi'],
      director: 'Denis Villeneuve',
      actors: ['Amy Adams', 'Jeremy Renner'],
      description: 'A linguist works to communicate with visitors from another world.',
      createdBy: idExample,
      ratingCount: 12,
      ratingSum: 52,
      averageRating: 4.33,
      createdAt: dateExample,
      updatedAt: dateExample,
      __v: 0,
    },
  });

/** A review document as stored: `movie` and `user` are id strings. */
export const ReviewSchema = z
  .object({
    _id: z.string(),
    movie: z.string(),
    user: z.string(),
    rating: z.number().int(),
    text: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    __v: z.number().int(),
  })
  .openapi('Review', {
    example: {
      _id: idExample,
      movie: '665f1c2e8a3b4c5d6e7f8092',
      user: '665f1c2e8a3b4c5d6e7f8093',
      rating: 4,
      text: 'Smart, patient and moving.',
      createdAt: dateExample,
      updatedAt: dateExample,
      __v: 0,
    },
  });

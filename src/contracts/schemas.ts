import { z } from 'zod';
import '../common/openapi_extend';
import { GENRES } from './dto';
import { analysisSchema, aspectSummarySchema } from '../schemas/analysis_schemas';

const idExample = '665f1c2e8a3b4c5d6e7f8091';
const dateExample = '2026-12-17T09:30:00.000Z';

export const ErrorResponseSchema = z
  .object({
    status: z.literal('fail'),
    message: z.string(),
  })
  .openapi('ErrorResponse', {
    example: { status: 'fail', message: 'Rating must be a whole number from 1 to 5.' },
  });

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

export const ReviewSchema = z
  .object({
    _id: z.string(),
    movie: z.string(),
    user: z.string(),
    rating: z.number().int(),
    text: z.string(),
    analysis: analysisSchema.optional(),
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

/** A movie as `GET /movies/{id}` answers it; the lists keep `Movie`. */
export const MovieDetailsSchema = MovieSchema.extend({
  aspectSummary: aspectSummarySchema.optional(),
}).openapi('MovieDetails');

const PageMetaSchema = z
  .object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int().openapi({ description: 'The number of items on all pages.' }),
    totalPages: z.number().int(),
  })
  .openapi('PageMeta', { example: { page: 1, limit: 20, total: 1, totalPages: 1 } });

export const MoviePageSchema = z
  .object({ data: MovieSchema.array(), meta: PageMetaSchema })
  .openapi('MoviePage');
export const ReviewPageSchema = z
  .object({ data: ReviewSchema.array(), meta: PageMetaSchema })
  .openapi('ReviewPage');
export const UserPageSchema = z
  .object({ data: UserSchema.array(), meta: PageMetaSchema })
  .openapi('UserPage');

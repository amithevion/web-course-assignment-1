// Zod schemas that mirror src/contracts/dto.ts, for OpenAPI. Pair contract section 3.2.
// A change here needs both partners' OK.
import { z } from 'zod';
import '../common/openapi/extend.js';
import { GENRES } from './dto.js';

const idExample = '665f1c2e8a3b4c5d6e7f8091';
const dateExample = '2026-12-17T09:30:00.000Z';

export const ErrorResponseSchema = z
  .object({
    error: z.object({
      code: z.enum([
        'VALIDATION_ERROR',
        'UNAUTHORIZED',
        'FORBIDDEN',
        'NOT_FOUND',
        'CONFLICT',
        'INTERNAL_ERROR',
      ]),
      message: z.string(),
      details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    }),
  })
  .openapi('ErrorResponse', {
    example: {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request is invalid.',
        details: [{ path: 'rating', message: 'Rating must be a whole number from 1 to 5.' }],
      },
    },
  });

export const PublicUserSchema = z
  .object({ id: z.string(), name: z.string() })
  .openapi('PublicUser', { example: { id: idExample, name: 'Dana Levi' } });

export const UserDtoSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(['user', 'admin']),
    createdAt: z.string(),
  })
  .openapi('UserDto', {
    example: {
      id: idExample,
      name: 'Dana Levi',
      email: 'dana@example.com',
      role: 'user',
      createdAt: dateExample,
    },
  });

export const RatingSummarySchema = z
  .object({
    average: z
      .number()
      .nullable()
      .openapi({ description: 'Rounded to 1 decimal; null when count is 0.' }),
    count: z.number().int(),
  })
  .openapi('RatingSummary', { example: { average: 4.3, count: 12 } });

export const MovieDtoSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    releaseYear: z.number().int(),
    genres: z.array(z.enum(GENRES)),
    director: z.string(),
    actors: z.array(z.string()),
    description: z.string(),
    rating: RatingSummarySchema,
    createdBy: PublicUserSchema.nullable().openapi({
      description: 'null when the creator account was deleted.',
    }),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('MovieDto', {
    example: {
      id: idExample,
      title: 'Arrival',
      releaseYear: 2016,
      genres: ['Drama', 'Sci-Fi'],
      director: 'Denis Villeneuve',
      actors: ['Amy Adams', 'Jeremy Renner'],
      description: 'A linguist works to communicate with visitors from another world.',
      rating: { average: 4.3, count: 12 },
      createdBy: { id: idExample, name: 'Dana Levi' },
      createdAt: dateExample,
      updatedAt: dateExample,
    },
  });

export const ReviewDtoSchema = z
  .object({
    id: z.string(),
    movieId: z.string(),
    user: PublicUserSchema,
    rating: z.number().int(),
    text: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('ReviewDto', {
    example: {
      id: idExample,
      movieId: idExample,
      user: { id: idExample, name: 'Dana Levi' },
      rating: 4,
      text: 'Smart, patient and moving.',
      createdAt: dateExample,
      updatedAt: dateExample,
    },
  });

export const PageMetaSchema = z
  .object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  })
  .openapi('PageMeta', { example: { page: 1, limit: 20, total: 1, totalPages: 1 } });

/** The list envelope for any item schema. Give each list its own `name` (for example "MoviePage"). */
export function PageSchema<T extends z.ZodType>(item: T, name: string) {
  return z.object({ data: z.array(item), meta: PageMetaSchema }).openapi(name);
}

import { z } from 'zod';
import type { Page } from '../../contracts/dto.js';
import { parseOrThrow } from '../middleware/validate.js';

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

/** Query schema for list endpoints; reuse it in a route's `request.query`. */
export const pagingQuerySchema = z.object({
  page: z.coerce
    .number({ error: 'page must be a whole number of 1 or more.' })
    .int({ error: 'page must be a whole number of 1 or more.' })
    .min(1, { error: 'page must be a whole number of 1 or more.' })
    .default(1),
  limit: z.coerce
    .number({ error: `limit must be a whole number from 1 to ${MAX_LIMIT}.` })
    .int({ error: `limit must be a whole number from 1 to ${MAX_LIMIT}.` })
    .min(1, { error: `limit must be a whole number from 1 to ${MAX_LIMIT}.` })
    .max(MAX_LIMIT, { error: `limit must be a whole number from 1 to ${MAX_LIMIT}.` })
    .default(DEFAULT_LIMIT),
});

export interface Paging {
  page: number;
  limit: number;
  /** Documents to skip: (page - 1) * limit */
  skip: number;
}

/** Reads page and limit from a query object; invalid values throw a 400 ValidationError. */
export function parsePaging(query: unknown): Paging {
  const { page, limit } = parseOrThrow(pagingQuerySchema, query ?? {});
  return { page, limit, skip: (page - 1) * limit };
}

/** Wraps one page of items in the list envelope (AD-8). */
export function toPage<T>(items: T[], total: number, page: number, limit: number): Page<T> {
  return {
    data: items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

import { z } from 'zod';
import './openapi_extend';

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

const PAGE_MESSAGE = 'page must be a whole number of 1 or more.';
const LIMIT_MESSAGE = `limit must be a whole number from 1 to ${MAX_LIMIT}.`;

export const pagingFields = {
  page: z.coerce
    .number({ error: PAGE_MESSAGE })
    .int({ error: PAGE_MESSAGE })
    .min(1, { error: PAGE_MESSAGE })
    .default(1)
    .openapi({ description: 'The page number, from 1.', example: 1 }),
  limit: z.coerce
    .number({ error: LIMIT_MESSAGE })
    .int({ error: LIMIT_MESSAGE })
    .min(1, { error: LIMIT_MESSAGE })
    .max(MAX_LIMIT, { error: LIMIT_MESSAGE })
    .default(DEFAULT_LIMIT)
    .openapi({ description: `Items per page, at most ${MAX_LIMIT}.`, example: DEFAULT_LIMIT }),
};

export const pagingQuerySchema = z.object(pagingFields);

export interface Paging {
  page: number;
  limit: number;
}

export interface Page<T> {
  data: T[];
  meta: Paging & { total: number; totalPages: number };
}

export function pagingOf(query: unknown): Paging {
  const { page = 1, limit = DEFAULT_LIMIT } = query as Partial<Paging>;
  return { page, limit };
}

export const skipOf = ({ page, limit }: Paging) => (page - 1) * limit;

export function toPage<T>(data: T[], total: number, { page, limit }: Paging): Page<T> {
  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

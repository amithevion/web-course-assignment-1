import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/index.js';
import type { ErrorDetail } from '../errors/index.js';

const GENERIC_MESSAGE = 'Request is invalid.';

export type RequestPart = 'params' | 'query' | 'body';

/**
 * Turns zod issues into the `details` entries of an ErrorResponse.
 * An issue with no field path reports the request part that failed.
 */
export function toDetails(error: z.ZodError, part: RequestPart = 'body'): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || part,
    message: issue.message,
  }));
}

/**
 * Parses `value` with `schema` or throws a ValidationError with one detail per issue.
 * A failed `params` part (a malformed id) uses its first issue as the message, e.g.
 * "id must be a valid id."; every other part says "Request is invalid." (EXPERIENCE.md State Patterns).
 */
export function parseOrThrow<T extends z.ZodType>(
  schema: T,
  value: unknown,
  part: RequestPart = 'body',
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message =
      part === 'params' ? (result.error.issues[0]?.message ?? GENERIC_MESSAGE) : GENERIC_MESSAGE;
    throw new ValidationError(message, toDetails(result.error, part));
  }
  return result.data;
}

export interface RequestSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

/**
 * Validates params, query and body in that order, before the handler runs (INV-9).
 * Parsed values go on `req.validated`, which is always set (`{}` when there is nothing to
 * parse); handlers never read raw `req.query`.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const validated: NonNullable<typeof req.validated> = {};
    if (schemas.params) validated.params = parseOrThrow(schemas.params, req.params, 'params');
    if (schemas.query) validated.query = parseOrThrow(schemas.query, req.query, 'query');
    if (schemas.body) validated.body = parseOrThrow(schemas.body, req.body ?? {}, 'body');
    req.validated = validated;
    next();
  };
}

import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ValidationError } from './errors';
import type { ErrorDetail } from './errors';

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
 * The parsed values replace `req.params`, `req.body` and `req.query`, so a handler reads
 * `req.params.id`, `req.body.x` and `req.query.x` as in the lectures and gets the coerced,
 * defaulted values. Express 5 defines `req.query` as a getter on the request prototype, so it
 * is replaced with `Object.defineProperty`.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    if (schemas.params) {
      req.params = parseOrThrow(schemas.params, req.params, 'params') as typeof req.params;
    }
    if (schemas.query) {
      const query = parseOrThrow(schemas.query, req.query, 'query');
      Object.defineProperty(req, 'query', {
        value: query,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    if (schemas.body) req.body = parseOrThrow(schemas.body, req.body ?? {}, 'body');
    next();
  };
}

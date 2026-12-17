import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/index.js';
import type { ErrorDetail } from '../errors/index.js';

/** Turns zod issues into the `details` entries of an ErrorResponse. */
export function toDetails(error: z.ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

/** Parses `value` with `schema` or throws a ValidationError with one detail per issue. */
export function parseOrThrow<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError('Request is invalid.', toDetails(result.error));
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
 * Parsed values go on `req.validated`; handlers never read raw `req.query`.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const validated: NonNullable<typeof req.validated> = {};
    if (schemas.params) validated.params = parseOrThrow(schemas.params, req.params);
    if (schemas.query) validated.query = parseOrThrow(schemas.query, req.query);
    if (schemas.body) validated.body = parseOrThrow(schemas.body, req.body ?? {});
    req.validated = validated;
    next();
  };
}

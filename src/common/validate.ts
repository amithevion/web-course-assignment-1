import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { sendError } from './send_error';

export type RequestPart = 'params' | 'query' | 'body';

export interface RequestSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

const GENERIC_MESSAGE = 'Request is invalid.';

/**
 * The message for a failed parse: the messages of the issues, joined, so the client sees every
 * problem at once. A failed `params` part (a malformed id) uses its first issue only, e.g.
 * "id must be a valid id."
 */
function messageOf(error: z.ZodError, part: RequestPart): string {
  const messages = [...new Set(error.issues.map((issue) => issue.message))];
  if (part === 'params') return messages[0] ?? GENERIC_MESSAGE;
  return messages.join(' ') || GENERIC_MESSAGE;
}

/**
 * Validates params, query and body in that order, before the handler runs (INV-9). A failure is
 * a 400 `sendError`. The parsed values replace `req.params`, `req.body` and `req.query`, so a
 * handler reads `req.params.id`, `req.body.x` and `req.query.x` as in the lectures and gets the
 * coerced, defaulted values. Express 5 defines `req.query` as a getter on the request prototype,
 * so it is replaced with `Object.defineProperty`.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res, next) => {
    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) return void sendError(res, messageOf(result.error, 'params'));
      req.params = result.data as typeof req.params;
    }
    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) return void sendError(res, messageOf(result.error, 'query'));
      Object.defineProperty(req, 'query', {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    if (schemas.body) {
      const result = schemas.body.safeParse(req.body ?? {});
      if (!result.success) return void sendError(res, messageOf(result.error, 'body'));
      req.body = result.data;
    }
    next();
  };
}

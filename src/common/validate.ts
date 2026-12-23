import { RequestHandler } from 'express';
import { z } from 'zod';
import { sendError } from './send_error';

export type RequestPart = 'params' | 'query' | 'body';

export interface RequestSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

const GENERIC_MESSAGE = 'Request is invalid.';

function messageOf(error: z.ZodError, part: RequestPart): string {
  const messages = [...new Set(error.issues.map((issue) => issue.message))];
  if (part === 'params') return messages[0] ?? GENERIC_MESSAGE;
  return messages.join(' ') || GENERIC_MESSAGE;
}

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
      // Express 5 defines `req.query` as a getter, so it cannot be assigned.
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

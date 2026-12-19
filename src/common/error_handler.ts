import type { ErrorRequestHandler } from 'express';
import { errorMessage, INTERNAL_MESSAGE, sendError } from './send_error';

function bodyParserType(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const type = (error as { type?: unknown }).type;
  return typeof type === 'string' ? type : undefined;
}

/**
 * Last-resort error handler (checklist E2): the handlers catch their own errors and answer
 * through `sendError`, so only what happens before a handler gets here (a body that is not JSON,
 * a body that is too large) or what no handler caught. It answers in the same `{ status: 'fail',
 * message }` shape.
 */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const type = bodyParserType(error);
  if (type === 'entity.parse.failed')
    return void sendError(res, 'Request body must be valid JSON.');
  if (type === 'entity.too.large') return void sendError(res, 'Request body is too large.');
  const message = errorMessage(error);
  if (message === INTERNAL_MESSAGE) {
    if (process.env.NODE_ENV !== 'test') console.error(error);
    return void sendError(res, message, 500);
  }
  sendError(res, message);
};

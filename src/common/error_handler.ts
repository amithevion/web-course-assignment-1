import { ErrorRequestHandler } from 'express';
import httpStatus from 'http-status';
import { logError } from './log_error';
import { errorStatus, sendCaughtError, sendError } from './send_error';

function bodyParserType(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const type = (error as { type?: unknown }).type;
  return typeof type === 'string' ? type : undefined;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const type = bodyParserType(error);
  if (type === 'entity.parse.failed')
    return void sendError(res, 'Request body must be valid JSON.');
  if (type === 'entity.too.large')
    return void sendError(res, 'Request body is too large.', httpStatus.REQUEST_ENTITY_TOO_LARGE);
  if (errorStatus(error) >= httpStatus.INTERNAL_SERVER_ERROR) logError(error);
  sendCaughtError(res, error);
};

import { ErrorRequestHandler } from 'express';
import httpStatus from 'http-status';
import { logError } from './log_error';
import { errorStatus, sendCaughtError, sendError } from './send_error';

const CLIENT_ERRORS: Record<string, { message: string; status: number }> = {
  'entity.parse.failed': {
    message: 'Request body must be valid JSON.',
    status: httpStatus.BAD_REQUEST,
  },
  'entity.too.large': {
    message: 'Request body is too large.',
    status: httpStatus.REQUEST_ENTITY_TOO_LARGE,
  },
  'parameters.too.many': {
    message: 'Request body has too many fields.',
    status: httpStatus.REQUEST_ENTITY_TOO_LARGE,
  },
  'encoding.unsupported': {
    message: 'Content-Encoding is not supported.',
    status: httpStatus.UNSUPPORTED_MEDIA_TYPE,
  },
  'charset.unsupported': {
    message: 'The charset of the request body is not supported.',
    status: httpStatus.UNSUPPORTED_MEDIA_TYPE,
  },
};

// Express and body-parser put `type` and `status` on the errors they raise.
function clientError(error: unknown): { message: string; status: number } | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { type, status } = error as { type?: unknown; status?: unknown };
  if (typeof type === 'string' && type in CLIENT_ERRORS) return CLIENT_ERRORS[type];
  if (error instanceof URIError)
    return { message: 'The address is not valid.', status: httpStatus.BAD_REQUEST };
  if (typeof status === 'number' && status >= 400 && status < 500)
    return { message: 'Request is invalid.', status };
  return undefined;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const known = clientError(error);
  if (known) return void sendError(res, known.message, known.status);
  if (errorStatus(error) >= httpStatus.INTERNAL_SERVER_ERROR) logError(error);
  sendCaughtError(res, error);
};

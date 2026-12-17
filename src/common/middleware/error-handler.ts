import type { ErrorRequestHandler } from 'express';
import type { ErrorBody } from '../../contracts/dto.js';
import { config } from '../../config/env.js';
import { AppError, ValidationError } from '../errors/index.js';

const INTERNAL_MESSAGE = 'Something went wrong. Try again.';

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
}

function bodyParserType(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const type = (error as { type?: unknown }).type;
  return typeof type === 'string' ? type : undefined;
}

/** Maps a thrown value to a typed AppError; anything unknown becomes a 500. */
function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (isDuplicateKeyError(error)) {
    return new AppError(409, 'CONFLICT', 'That value is already in use.');
  }
  const type = bodyParserType(error);
  if (type === 'entity.parse.failed') {
    return new ValidationError('Request body must be valid JSON.');
  }
  if (type === 'entity.too.large') {
    return new ValidationError('Request body is too large.');
  }
  return new AppError(500, 'INTERNAL_ERROR', INTERNAL_MESSAGE);
}

/** Central error handler (AD-3): every error leaves in the ErrorResponse shape (INV-6). */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const appError = toAppError(error);
  if (appError.status === 500 && config.NODE_ENV !== 'test') {
    console.error(error);
  }
  const body: ErrorBody = {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details ? { details: appError.details } : {}),
    },
  };
  res.status(appError.status).json(body);
};

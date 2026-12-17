import type { ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import type { ErrorBody } from '../contracts/dto';
import { config } from '../config/env';
import { AppError, ValidationError } from '../common/errors';
import type { ErrorDetail } from '../common/errors';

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

/** The public name of a field: `_id` is shown as `id`. */
const fieldName = (path: string) => (path === '_id' ? 'id' : path);

/** Says what is wrong with a value that Mongoose could not cast, without naming Mongoose types. */
function castMessage(error: mongoose.Error.CastError): string {
  const field = fieldName(error.path);
  switch (error.kind) {
    case 'ObjectId':
      return `${field} must be a valid id.`;
    case 'Number':
      return `${field} must be a number.`;
    case 'Boolean':
      return `${field} must be true or false.`;
    case 'Date':
      return `${field} must be a valid date.`;
    default:
      return `${field} is not valid.`;
  }
}

/** True for the text Mongoose writes itself ("Validator failed for path `x`...", "Path `x` ..."), which has backticks and may hold the value. */
const isMongooseText = (message: string) => /^(Validator failed|Path `)/.test(message);

/**
 * Plain text for a failed Mongoose validator. A validator with its own message keeps it; one
 * without gets "<path> is invalid.", never Mongoose's raw text.
 */
function validatorMessage(error: mongoose.Error.ValidatorError): string {
  const field = fieldName(error.path);
  switch (error.kind) {
    case 'required':
      return `${field} is required.`;
    case 'enum':
      return `${field} is not an allowed value.`;
    case 'minlength':
    case 'maxlength':
      return `${field} has the wrong length.`;
    case 'min':
    case 'max':
      return `${field} is out of range.`;
    case 'regexp':
      return `${field} is not valid.`;
    default:
      return error.message && !isMongooseText(error.message)
        ? error.message
        : `${field} is invalid.`;
  }
}

function mongooseDetails(error: mongoose.Error.ValidationError): ErrorDetail[] {
  return Object.values(error.errors).map((inner) =>
    inner instanceof mongoose.Error.CastError
      ? { path: fieldName(inner.path), message: castMessage(inner) }
      : { path: fieldName(inner.path), message: validatorMessage(inner) },
  );
}

/** Maps a thrown value to a typed AppError; anything unknown becomes a 500. */
function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  // Bad data that reached Mongoose (for example through BaseController.create or update).
  if (error instanceof mongoose.Error.ValidationError) {
    return new ValidationError('Request is invalid.', mongooseDetails(error));
  }
  if (error instanceof mongoose.Error.CastError) {
    return new ValidationError('Request is invalid.', [
      { path: fieldName(error.path), message: castMessage(error) },
    ]);
  }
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

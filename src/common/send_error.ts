import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

/**
 * The one error helper (lecture 02 A s21): answers `{ status: 'fail', message }`. The slide's
 * helper is always 400; the optional status only serves 403 and 404, which the lectures answer
 * with their own calls.
 */
export const sendError = (res: Response, message: string, status = 400) =>
  res.status(status).send({ status: 'fail', message });

export const INTERNAL_MESSAGE = 'Something went wrong. Try again.';

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
}

/** Says what is wrong with a value that Mongoose could not cast, without naming Mongoose types. */
function castMessage(error: mongoose.Error.CastError): string {
  const field = error.path === '_id' ? 'id' : error.path;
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
  switch (error.kind) {
    case 'required':
      return `${error.path} is required.`;
    case 'enum':
      return `${error.path} is not an allowed value.`;
    case 'minlength':
    case 'maxlength':
      return `${error.path} has the wrong length.`;
    case 'min':
    case 'max':
      return `${error.path} is out of range.`;
    case 'regexp':
      return `${error.path} is not valid.`;
    default:
      return error.message && !isMongooseText(error.message)
        ? error.message
        : `${error.path} is invalid.`;
  }
}

/**
 * The message a catch block sends with `sendError(res, errorMessage(error))`. The lectures send
 * `err.message`; this keeps that for the jwt errors (`jwt expired`, `invalid signature`) and for
 * an `Error` that the code threw on purpose, turns the errors that Mongoose and the driver write
 * for themselves (validation, cast, duplicate key) into plain text, and never lets a stack, a
 * connection string or a stored value reach a client.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof mongoose.Error.ValidationError) {
    return Object.values(error.errors)
      .map((inner) =>
        inner instanceof mongoose.Error.CastError ? castMessage(inner) : validatorMessage(inner),
      )
      .join(' ');
  }
  if (error instanceof mongoose.Error.CastError) return castMessage(error);
  if (isDuplicateKeyError(error)) return 'That value is already in use.';
  if (error instanceof jwt.JsonWebTokenError) return error.message;
  if (error instanceof Error && error.constructor === Error) return error.message;
  return INTERNAL_MESSAGE;
}

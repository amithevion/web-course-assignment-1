import { Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

export const sendError = (res: Response, message: string, status = 400) =>
  res.status(status).send({ status: 'fail', message });

export const INTERNAL_MESSAGE = 'Something went wrong. Try again.';

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
}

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

const isMongooseText = (message: string) => /^(Validator failed|Path `)/.test(message);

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

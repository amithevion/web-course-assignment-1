import { Response } from 'express';
import httpStatus from 'http-status';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

export const sendError = (
  res: Response,
  message: string,
  status: number = httpStatus.BAD_REQUEST,
) => {
  // HTTP requires this header on every 401.
  if (status === httpStatus.UNAUTHORIZED && !res.get('WWW-Authenticate'))
    res.set('WWW-Authenticate', 'Bearer');
  return res.status(status).send({ status: 'fail', message });
};

export const sendInvalidToken = (res: Response, message: string) => {
  res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
  return sendError(res, message, httpStatus.UNAUTHORIZED);
};

export const INTERNAL_MESSAGE = 'Something went wrong. Try again.';
export const UNAVAILABLE_MESSAGE = 'The service is not available right now. Try again later.';

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
}

const {
  MongoNetworkError,
  MongoNotConnectedError,
  MongoServerSelectionError,
  MongoTopologyClosedError,
} = mongoose.mongo;

function isDatabaseDown(error: unknown): boolean {
  return (
    error instanceof MongoNetworkError ||
    error instanceof MongoServerSelectionError ||
    error instanceof MongoNotConnectedError ||
    error instanceof MongoTopologyClosedError ||
    (error instanceof mongoose.MongooseError && error.message.includes('buffering timed out'))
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
  if (isDatabaseDown(error)) return UNAVAILABLE_MESSAGE;
  return INTERNAL_MESSAGE;
}

export function errorStatus(error: unknown): number {
  if (error instanceof mongoose.Error.ValidationError) return httpStatus.BAD_REQUEST;
  if (error instanceof mongoose.Error.CastError) return httpStatus.BAD_REQUEST;
  if (isDuplicateKeyError(error)) return httpStatus.CONFLICT;
  if (error instanceof jwt.JsonWebTokenError) return httpStatus.UNAUTHORIZED;
  return isDatabaseDown(error) ? httpStatus.SERVICE_UNAVAILABLE : httpStatus.INTERNAL_SERVER_ERROR;
}

export const sendCaughtError = (res: Response, error: unknown) =>
  sendError(res, errorMessage(error), errorStatus(error));

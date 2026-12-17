import type { RequestHandler } from 'express';
import { NotFoundError } from '../errors/index.js';

/** Last route: anything that matched nothing becomes a 404 ErrorResponse. */
export const notFound: RequestHandler = (req) => {
  const path = req.originalUrl.split('?')[0];
  throw new NotFoundError(`Route not found: ${req.method} ${path}.`);
};

import { RequestHandler } from 'express';
import httpStatus from 'http-status';
import { sendError } from './send_error';

export const notFound: RequestHandler = (req, res) => {
  const path = req.originalUrl.split('?')[0];
  sendError(res, `Route not found: ${req.method} ${path}.`, httpStatus.NOT_FOUND);
};

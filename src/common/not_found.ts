import type { RequestHandler } from 'express';
import { sendError } from './send_error';

/** Last route: anything that matched nothing becomes a 404 in the `sendError` shape. */
export const notFound: RequestHandler = (req, res) => {
  const path = req.originalUrl.split('?')[0];
  sendError(res, `Route not found: ${req.method} ${path}.`, 404);
};

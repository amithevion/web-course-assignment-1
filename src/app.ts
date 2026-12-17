import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { healthRouter } from './common/http/health.routes';
import { errorHandler } from './common/middleware/error-handler';
import { notFound } from './common/middleware/not-found';
import { config } from './config/env';
import { docsRouter } from './docs/docs.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { authRouter } from './modules/auth/auth.routes';
import { moviesRouter } from './modules/movies/movies.routes';
import { registerHalfAPorts } from './modules/register-ports';
import { reviewsRouter } from './modules/reviews/reviews.routes';
import { usersRouter } from './modules/users/users.routes';

export const API_PREFIX = '/api/v1';

/**
 * Builds the Express app without listening (pair contract 3.4). Mount paths are fixed here:
 * every module router at /api/v1, the docs router at the root. Half B's routers start empty.
 */
export function createApp(): Express {
  // First, so Half A's ports are registered before any request and whatever else was imported
  // first (pair contract 3.5).
  registerHalfAPorts();
  const app = express();
  app.use(helmet());
  app.use(cors());
  if (config.NODE_ENV !== 'test') app.use(morgan('dev'));
  app.use(express.json());

  // /health answers at the root for smoke checks and under /api/v1 so the OpenAPI server URL fits.
  app.use(healthRouter);
  app.use(API_PREFIX, healthRouter);
  app.use(API_PREFIX, authRouter, usersRouter, reviewsRouter, moviesRouter, adminRouter);
  app.use(docsRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

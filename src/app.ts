import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { healthRouter } from './common/http/health.routes.js';
import { errorHandler } from './common/middleware/error-handler.js';
import { notFound } from './common/middleware/not-found.js';
import { config } from './config/env.js';
import { docsRouter } from './docs/docs.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { moviesRouter } from './modules/movies/movies.routes.js';
import { reviewsRouter } from './modules/reviews/reviews.routes.js';
import { usersRouter } from './modules/users/users.routes.js';

export const API_PREFIX = '/api/v1';

/**
 * Builds the Express app without listening (pair contract 3.4). Mount paths are fixed here:
 * every module router at /api/v1, the docs router at the root. Half B's routers start empty.
 */
export function createApp(): Express {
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

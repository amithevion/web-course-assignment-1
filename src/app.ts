import dotenv from 'dotenv';

dotenv.config({ quiet: true });

import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { healthRouter } from './routes/health_routes';
import { errorHandler } from './middleware/error_handler';
import { notFound } from './middleware/not_found';
import { connectDb } from './db/connect';
import { docsRouter } from './routes/docs_routes';
import { adminRouter } from './routes/admin_routes';
import { authRouter } from './routes/auth_routes';
import { moviesRouter } from './routes/movies_routes';
import { registerHalfAPorts } from './services/register_ports';
import { reviewsRouter } from './routes/reviews_routes';
import { usersRouter } from './routes/users_routes';

export const API_PREFIX = '/api/v1';

/**
 * Builds the Express app without connecting or listening (pair contract 3.4). Mount paths are
 * fixed here: every router at /api/v1, the docs router at the root. Half B's routers start empty.
 * The server and the tests use `initApp()`; this is for a test that needs an app without a database.
 */
export function createApp(): Express {
  // First, so Half A's ports are registered before any request and whatever else was imported
  // first (pair contract 3.5).
  registerHalfAPorts();
  const app = express();
  app.use(helmet());
  app.use(cors());
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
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

/**
 * The app as a promise (lecture 01 C): connects MongoDB, then resolves with the Express app, so
 * the server and the tests wait for the database. It rejects when MongoDB cannot be reached.
 */
export async function initApp(): Promise<Express> {
  await connectDb(process.env.MONGO_URI as string);
  return createApp();
}

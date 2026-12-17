import dotenv from 'dotenv';

dotenv.config({ quiet: true });

import os from 'node:os';
import bodyParser from 'body-parser';
import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { errorHandler } from './common/error_handler';
import { notFound } from './common/not_found';
import { adminRouter } from './routes/admin_routes';
import { authRouter } from './routes/auth_routes';
import { docsRouter } from './routes/docs_routes';
import { healthRouter } from './routes/health_routes';
import { moviesRouter } from './routes/movies_routes';
import { reviewsRouter } from './routes/reviews_routes';
import { usersRouter } from './routes/users_routes';
import { registerHalfAPorts } from './services/register_ports';

const API_PREFIX = '/api/v1';

/**
 * The app as a promise (lectures 02 B): it connects MongoDB, then resolves with the Express app,
 * so the server and the tests wait for the database. `server.ts` and the tests import it as
 * `appPromise`. It rejects (after logging) when MongoDB cannot be reached, so the server stops
 * with an error instead of waiting for ever; the slide's `.catch` only logs.
 */
const promise = new Promise<Express>((resolve, reject) => {
  const db = mongoose.connection;
  db.on('error', (error) => console.log(error));
  db.once('open', () => console.log('Connected to Database'));
  // `runtimeAdapters` hands the driver the `os` module up front. Without it the driver loads `os`
  // with a dynamic `import()`, which Jest's sandbox refuses; the handshake then goes out without
  // client metadata and the server rejects the connection (Mongoose 9 has no `useNewUrlParser`).
  mongoose
    .connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } })
    .then(() => {
      console.log('pass mongo connect');
      // First, so Half A's ports are registered before any request and whatever else was
      // imported first (pair contract 3.5).
      registerHalfAPorts();
      const app = express();
      app.use(helmet());
      app.use(cors());
      if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
      app.use(bodyParser.json());
      app.use(bodyParser.urlencoded({ extended: true }));

      // Routers: the mounts stay as they are until the API batch. /health answers at the root for
      // smoke checks and under /api/v1 so the OpenAPI server URL fits.
      app.use(healthRouter);
      app.use(API_PREFIX, healthRouter);
      app.use(API_PREFIX, authRouter, usersRouter, reviewsRouter, moviesRouter, adminRouter);
      app.use(docsRouter);

      app.use(notFound);
      app.use(errorHandler);
      resolve(app);
    })
    .catch((err) => {
      console.log(err);
      reject(err);
    });
});

export = promise;

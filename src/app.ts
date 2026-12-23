import dotenv from 'dotenv';

dotenv.config({ quiet: true });

import os from 'node:os';
import bodyParser from 'body-parser';
import cors from 'cors';
import express from 'express';
import { Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { errorHandler } from './common/error_handler';
import { notFound } from './common/not_found';
import authRoute from './routes/auth_route';
import docsRoute from './routes/docs_route';
import healthRoute from './routes/health_route';
import indexRouter from './routes/index';
import movieRoute from './routes/movie_route';
import reviewRoute from './routes/review_route';
import userRoute from './routes/user_route';
import { registerHalfBPorts } from './services/register_half_b_ports';
import { registerHalfAPorts } from './services/register_ports';

/**
 * The app as a promise (lectures 02 B): it connects MongoDB, then resolves with the Express app,
 * so the server and the tests wait for the database. `server.ts` and the tests import it as
 * `appPromise`. It rejects (after logging) when MongoDB cannot be reached, so the server stops
 * with an error instead of waiting for ever; the slide's `.catch` only logs.
 */
const promise = new Promise<Express>((resolve, reject) => {
  const db = mongoose.connection;
  db.on('error', (error) => console.log(error));
  db.once('open', () => {
    if (process.env.NODE_ENV !== 'test') console.log('Connected to Database');
  });
  // `runtimeAdapters` hands the driver the `os` module up front. Without it the driver loads `os`
  // with a dynamic `import()`, which Jest's sandbox refuses; the handshake then goes out without
  // client metadata and the server rejects the connection (Mongoose 9 has no `useNewUrlParser`).
  mongoose
    .connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } })
    .then(() => {
      // First, so Half A's ports are registered before any request and whatever else was
      // imported first (pair contract 3.5).
      registerHalfAPorts();
      registerHalfBPorts();
      const app = express();
      app.use(helmet());
      app.use(cors());
      if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
      app.use(bodyParser.json());
      app.use(bodyParser.urlencoded({ extended: true }));

      // Routers, one `app.use` per router, plural paths and no version prefix (lectures 01 A s41,
      // 02 A s14, 02 B s18). `/health` and the docs routes keep their own paths.
      app.use('/', indexRouter);
      app.use('/auth', authRoute);
      app.use('/reviews', reviewRoute);
      app.use('/users', userRoute);
      app.use('/movies', movieRoute);
      app.use(healthRoute);
      app.use(docsRoute);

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

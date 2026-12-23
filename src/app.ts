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
import { checkEnv } from './common/check_env';
import { errorHandler } from './common/error_handler';
import { notFound } from './common/not_found';
import authRoute from './routes/auth_route';
import docsRoute from './routes/docs_route';
import healthRoute from './routes/health_route';
import indexRouter from './routes/index';
import movieRoute from './routes/movie_route';
import reviewRoute from './routes/review_route';
import userRoute from './routes/user_route';
import { registerPorts } from './services/register_ports';

const promise = new Promise<Express>((resolve, reject) => {
  checkEnv();
  const db = mongoose.connection;
  db.on('error', (error) => console.log(error));
  db.once('open', () => {
    if (process.env.NODE_ENV !== 'test') console.log('Connected to Database');
  });
  mongoose
    .connect(process.env.MONGO_URI as string, {
      // Avoids a dynamic import that Jest's sandbox refuses.
      runtimeAdapters: { os },
      // While the database is down, requests answer 503 after this long.
      serverSelectionTimeoutMS: 5000,
    })
    .then(() => {
      registerPorts();
      const app = express();
      app.use(helmet());
      app.use(cors());
      if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
      app.use(bodyParser.json());
      app.use(bodyParser.urlencoded({ extended: true }));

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

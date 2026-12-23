import { Express } from 'express';
import mongoose from 'mongoose';

describe('app connection logs (E01-REQ-84)', () => {
  let log: jest.SpyInstance;
  let isolatedMongoose: typeof mongoose;
  let appPromise: Promise<Express>;

  beforeAll(async () => {
    const nodeEnv = process.env.NODE_ENV;
    // The "connected" line is silent when NODE_ENV is `test`.
    process.env.NODE_ENV = 'development';
    log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      isolatedMongoose = require('mongoose');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      appPromise = require('../../app');
    });
    try {
      await appPromise;
    } finally {
      process.env.NODE_ENV = nodeEnv;
    }
  });

  afterAll(async () => {
    await isolatedMongoose.disconnect();
    log.mockRestore();
  });

  test('logs "Connected to Database" when the connection opens', () => {
    expect(log).toHaveBeenCalledWith('Connected to Database');
  });

  test('logs a connection error', () => {
    const error = new Error('connection lost');
    isolatedMongoose.connection.emit('error', error);
    expect(log).toHaveBeenCalledWith(error);
  });
});

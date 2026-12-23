import mongoose from 'mongoose';
import appPromise from '../app';
import request from 'supertest';
import { Express } from 'express';

let app: Express;

beforeAll(async () => {
  app = await appPromise;
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

afterEach(() => {
  Reflect.deleteProperty(mongoose.connection, 'readyState');
});

describe('GET /health', () => {
  test('returns 200 with status ok and the database connected', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  test('is no longer served under /api/v1 (E01-REQ-113, row R11)', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.statusCode).toEqual(404);
  });

  test('returns 503 with the database disconnected when the connection is down', async () => {
    Object.defineProperty(mongoose.connection, 'readyState', { get: () => 0, configurable: true });
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'disconnected' });
  });
});

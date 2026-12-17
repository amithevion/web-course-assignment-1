import mongoose from 'mongoose';
import appPromise from '../../app';
import movieRoute from '../../routes/movie_route';
import docsRoute from '../../routes/docs_route';
import request from 'supertest';
import { api, setupTestDb } from '../helpers';

setupTestDb();

describe('the app', () => {
  it('returns 404 in the ErrorResponse shape for an unknown route', async () => {
    const res = await api().get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route not found: GET /api/v1/nope.' },
    });
  });

  it('does not mount the index router yet: GET / is still a 404 (E01-REQ-108)', async () => {
    const res = await api().get('/');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 404 in the ErrorResponse shape for an unknown root route', async () => {
    const res = await api().post('/nowhere');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns a 400 ErrorResponse for malformed JSON', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"bad":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('sets security headers', async () => {
    const res = await api().get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('partner routers (E01-REQ-21)', () => {
  it('exports an empty movie router', () => {
    expect(typeof movieRoute).toBe('function');
    expect(movieRoute.stack).toEqual([]);
  });

  it('exports the docs router, which Half A fills in since pair contract 3.4', () => {
    expect(typeof docsRoute).toBe('function');
    expect(docsRoute.stack.length).toBeGreaterThan(0);
  });

  it('mounts movieRoute at /api/v1', async () => {
    movieRoute.get('/ping', (_req, res) => {
      res.json({ pong: true });
    });
    try {
      const res = await api().get('/api/v1/ping');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ pong: true });
      expect((await api().get('/ping')).status).toBe(404);
    } finally {
      movieRoute.stack.pop();
    }
  });

  it('mounts docsRoute at the root', async () => {
    docsRoute.get('/ping-docs', (_req, res) => {
      res.json({ pong: true });
    });
    try {
      const res = await api().get('/ping-docs');
      expect(res.status).toBe(200);
      expect((await api().get('/api/v1/ping-docs')).status).toBe(404);
    } finally {
      docsRoute.stack.pop();
    }
  });
});

describe('the app promise (E01-REQ-83, E01-REQ-84, E01-REQ-85)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves with an Express app only after MongoDB is connected, on the test database', async () => {
    const app = await appPromise;
    expect(typeof app).toBe('function');
    expect(mongoose.connection.readyState).toBe(1);
    expect(mongoose.connection.name).toBe('movie-reviews-test');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  it('resolves to the same app on every await', async () => {
    expect(await appPromise).toBe(await appPromise);
  });

  it('parses urlencoded bodies as well as JSON (body-parser, lecture 02 B)', async () => {
    const res = await api()
      .post('/api/v1/auth/login')
      .type('form')
      .send('email=nobody%40example.com&password=Secret123');
    // The form body reached the handler: the email is just unknown (401), not a missing body (400).
    expect(res.status).toBe(401);
  });

  it('rejects, after logging the error, when MongoDB cannot be reached', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    let outcome: Promise<unknown> | undefined;
    // A fresh copy of the app module and of mongoose, so the real connection is left alone.
    await jest.isolateModulesAsync(async () => {
      const driver = (await import('mongoose')).default;
      jest.spyOn(driver, 'connect').mockRejectedValue(new Error('connect ECONNREFUSED'));
      const app = (await import('../../app')) as unknown as { default: Promise<unknown> };
      // Handled at once, so the rejection is never reported as unhandled.
      outcome = app.default.then(
        () => 'resolved',
        (error: unknown) => error,
      );
    });
    expect(await outcome).toEqual(new Error('connect ECONNREFUSED'));
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: 'connect ECONNREFUSED' }));
  });
});

import mongoose from 'mongoose';
import appPromise from '../app';
import movieRoute from '../routes/movie_route';
import docsRoute from '../routes/docs_route';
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

describe('the app', () => {
  test('returns 404 in the sendError shape for an unknown route', async () => {
    const res = await request(app).get('/nope');
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Route not found: GET /nope.' });
  });

  test('answers GET / with 200 and the text Movie Reviews API (E01-REQ-114, row R10)', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toEqual(200);
    expect(res.text).toBe('Movie Reviews API');
  });

  test('has no /api/v1 prefix any more: the old paths are 404 (E01-REQ-113)', async () => {
    for (const [method, path] of [
      ['get', '/api/v1/health'],
      ['post', '/api/v1/auth/login'],
      ['get', '/api/v1/reviews'],
      ['get', '/api/v1/users/me'],
    ] as const) {
      const res = await request(app)[method](path);
      expect(res.statusCode).toEqual(404);
      expect(res.body.status).toBe('fail');
    }
  });

  test('returns 404 in the sendError shape for an unknown root route', async () => {
    const res = await request(app).post('/nowhere');
    expect(res.statusCode).toEqual(404);
    expect(res.body.status).toBe('fail');
  });

  test('returns a 400 in the sendError shape for malformed JSON', async () => {
    const res = await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"bad":');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'Request body must be valid JSON.' });
  });

  test('a broken address is a 400, not a 500', async () => {
    const res = await request(app).get('/movies/%ZZ');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'The address is not valid.' });
  });

  test('a body in an unsupported encoding or charset is a 415', async () => {
    const encoding = await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'foo')
      .send('{}');
    expect(encoding.statusCode).toEqual(415);
    expect(encoding.body).toEqual({
      status: 'fail',
      message: 'Content-Encoding is not supported.',
    });
    const charset = await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json; charset=foo')
      .send('{}');
    expect(charset.statusCode).toEqual(415);
    expect(charset.body).toEqual({
      status: 'fail',
      message: 'The charset of the request body is not supported.',
    });
  });

  test('a form with more than 1,000 fields is a 413', async () => {
    const res = await request(app)
      .post('/auth/login')
      .type('form')
      .send(Array.from({ length: 1001 }, (_, i) => `f${i}=1`).join('&'));
    expect(res.statusCode).toEqual(413);
    expect(res.body).toEqual({ status: 'fail', message: 'Request body has too many fields.' });
  });

  test('sets security headers', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('movie and docs routers (E01-REQ-21)', () => {
  test('exports the movie router with its routes', () => {
    expect(typeof movieRoute).toBe('function');
    expect(movieRoute.stack.length).toBeGreaterThan(0);
  });

  test('exports the docs router with its routes', () => {
    expect(typeof docsRoute).toBe('function');
    expect(docsRoute.stack.length).toBeGreaterThan(0);
  });

  test('mounts movieRoute at /movies', async () => {
    const res = await request(app).get('/movies');
    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.body.data)).toEqual(true);
    expect((await request(app).get('/ping')).statusCode).toEqual(404);
  });

  test('mounts docsRoute at the root', async () => {
    docsRoute.get('/ping-docs', (_req, res) => {
      res.json({ pong: true });
    });
    try {
      const res = await request(app).get('/ping-docs');
      expect(res.statusCode).toEqual(200);
      expect((await request(app).get('/auth/ping-docs')).statusCode).toEqual(404);
    } finally {
      docsRoute.stack.pop();
    }
  });
});

describe('the app promise (E01-REQ-83, E01-REQ-84, E01-REQ-85)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('resolves with an Express app only after MongoDB is connected, on the test database', async () => {
    const resolved = await appPromise;
    expect(typeof resolved).toBe('function');
    expect(mongoose.connection.readyState).toBe(1);
    expect(mongoose.connection.name).toBe('movie-reviews-test');
    const res = await request(resolved).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  test('resolves to the same app on every await', async () => {
    expect(await appPromise).toBe(await appPromise);
  });

  test('parses urlencoded bodies as well as JSON (body-parser, lecture 02 B)', async () => {
    const res = await request(app)
      .post('/auth/login')
      .type('form')
      .send('email=nobody%40example.com&password=Secret123');
    expect(res.statusCode).toEqual(401);
    expect(res.body).toEqual({ status: 'fail', message: 'bad email or password' });
  });

  test('rejects with the names of the missing environment variables', async () => {
    const original = process.env.TOKEN_EXPIRATION;
    // An empty value stays empty: dotenv does not overwrite it.
    process.env.TOKEN_EXPIRATION = '';
    let outcome: Promise<unknown> | undefined;
    try {
      await jest.isolateModulesAsync(async () => {
        const loaded = (await import('../app')) as unknown as { default: Promise<unknown> };
        outcome = loaded.default.catch((error: unknown) => error);
      });
    } finally {
      process.env.TOKEN_EXPIRATION = original;
    }
    expect(await outcome).toMatchObject({
      message: 'Missing environment variables: TOKEN_EXPIRATION. See .env.example.',
    });
  });

  test('rejects, after logging the error, when MongoDB cannot be reached', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    let outcome: Promise<unknown> | undefined;
    await jest.isolateModulesAsync(async () => {
      const driver = (await import('mongoose')).default;
      jest.spyOn(driver, 'connect').mockRejectedValue(new Error('connect ECONNREFUSED'));
      const loaded = (await import('../app')) as unknown as { default: Promise<unknown> };
      outcome = loaded.default.then(
        () => 'resolved',
        (error: unknown) => error,
      );
    });
    expect(await outcome).toEqual(new Error('connect ECONNREFUSED'));
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: 'connect ECONNREFUSED' }));
  });
});

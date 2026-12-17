import type { Router } from 'express';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { adminRouter } from '../../src/modules/admin/admin.routes.js';
import { moviesRouter } from '../../src/modules/movies/movies.routes.js';
import { docsRouter } from '../../src/docs/docs.routes.js';
import request from 'supertest';
import { setupTestDb } from '../helpers/index.js';

setupTestDb();

describe('createApp', () => {
  it('returns 404 in the ErrorResponse shape for an unknown route', async () => {
    const res = await request(createApp()).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route not found: GET /api/v1/nope.' },
    });
  });

  it('returns 404 in the ErrorResponse shape for an unknown root route', async () => {
    const res = await request(createApp()).post('/nowhere');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns a 400 ErrorResponse for malformed JSON', async () => {
    const res = await request(createApp())
      .post('/api/v1/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"bad":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('sets security headers', async () => {
    const res = await request(createApp()).get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('partner routers (E01-REQ-21)', () => {
  it('exports empty routers', () => {
    for (const router of [moviesRouter, adminRouter]) {
      expect(typeof router).toBe('function');
      expect(router.stack).toEqual([]);
    }
  });

  it('exports the docs router, which Half A fills in since pair contract 3.4', () => {
    expect(typeof docsRouter).toBe('function');
    expect(docsRouter.stack.length).toBeGreaterThan(0);
  });

  it.each([
    ['moviesRouter', moviesRouter, '/api/v1/ping'],
    ['adminRouter', adminRouter, '/api/v1/ping-admin'],
  ] as [string, Router, string][])('mounts %s at /api/v1', async (_name, router, url) => {
    const path = url.replace('/api/v1', '');
    router.get(path, (_req, res) => {
      res.json({ pong: true });
    });
    try {
      const res = await request(createApp()).get(url);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ pong: true });
      expect((await request(createApp()).get(path)).status).toBe(404);
    } finally {
      router.stack.pop();
    }
  });

  it('mounts docsRouter at the root', async () => {
    docsRouter.get('/ping-docs', (_req, res) => {
      res.json({ pong: true });
    });
    try {
      const res = await request(createApp()).get('/ping-docs');
      expect(res.status).toBe(200);
      expect((await request(createApp()).get('/api/v1/ping-docs')).status).toBe(404);
    } finally {
      docsRouter.stack.pop();
    }
  });
});

import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/common/errors/index.js';
import { errorHandler } from '../../src/common/middleware/error-handler.js';
import { notFound } from '../../src/common/middleware/not-found.js';

function appThrowing(thrower: () => unknown) {
  const app = express();
  app.use(express.json());
  app.get('/boom', () => {
    throw thrower();
  });
  app.get('/reject', async () => {
    throw thrower();
  });
  app.post('/json', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('error classes', () => {
  it.each([
    [new ValidationError('bad', [{ path: 'a', message: 'm' }]), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError('no'), 401, 'UNAUTHORIZED'],
    [new ForbiddenError('no'), 403, 'FORBIDDEN'],
    [new NotFoundError('gone'), 404, 'NOT_FOUND'],
    [new ConflictError('dup'), 409, 'CONFLICT'],
  ])('%o maps to status %i and code %s', (error, status, code) => {
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(status);
    expect(error.code).toBe(code);
  });
});

describe('errorHandler', () => {
  it('maps AppError subclasses to the ErrorResponse shape, including details', async () => {
    const details = [{ path: 'rating', message: 'Rating must be a whole number from 1 to 5.' }];
    const res = await request(
      appThrowing(() => new ValidationError('Request is invalid.', details)),
    ).get('/boom');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request is invalid.', details },
    });
  });

  it('omits details when there are none', async () => {
    const res = await request(appThrowing(() => new ForbiddenError('Nope.'))).get('/boom');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: { code: 'FORBIDDEN', message: 'Nope.' } });
  });

  it('forwards rejected promises from async handlers (Express 5)', async () => {
    const res = await request(appThrowing(() => new NotFoundError('Movie not found.'))).get(
      '/reject',
    );
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 500 INTERNAL_ERROR with the fixed message and no stack trace', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(appThrowing(() => new Error('secret internals'))).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Try again.' },
    });
    expect(JSON.stringify(res.body)).not.toContain('secret internals');
    expect(JSON.stringify(res.body)).not.toContain('at ');
    log.mockRestore();
  });

  it('maps a Mongo duplicate key error (11000) to 409 CONFLICT', async () => {
    const res = await request(
      appThrowing(() => Object.assign(new Error('E11000 duplicate key'), { code: 11000 })),
    ).get('/boom');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(JSON.stringify(res.body)).not.toContain('E11000');
  });

  it('maps malformed JSON bodies to 400 VALIDATION_ERROR', async () => {
    const res = await request(appThrowing(() => null))
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('Request body must be valid JSON.');
  });

  it('maps an oversized body to 400 VALIDATION_ERROR', async () => {
    const res = await request(appThrowing(() => null))
      .post('/json')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ big: 'x'.repeat(200_000) }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('notFound', () => {
  it('returns 404 in the ErrorResponse shape naming method and path', async () => {
    const res = await request(appThrowing(() => null)).get('/api/v1/nope?x=1');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route not found: GET /api/v1/nope.' },
    });
  });
});

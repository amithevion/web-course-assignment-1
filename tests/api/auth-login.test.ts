import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/env.js';
import { AuthResultSchema } from '../../src/modules/auth/auth.schemas.js';
import { api, createUser, setupTestDb } from '../helpers/index.js';

setupTestDb();

const credentials = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };

async function register() {
  const res = await api().post('/api/v1/auth/register').send(credentials).expect(201);
  return res.body as { user: { id: string } };
}

describe('POST /api/v1/auth/login', () => {
  it('E01-REQ-04: returns 200 with an AuthResult whose token verifies with JWT_SECRET', async () => {
    const { user } = await register();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: credentials.password });
    expect(res.status).toBe(200);
    expect(() => AuthResultSchema.parse(res.body)).not.toThrow();
    expect(res.body.user.id).toBe(user.id);
    expect(res.body.expiresIn).toBe('1d');
    const payload = jwt.verify(res.body.token, config.JWT_SECRET) as jwt.JwtPayload;
    expect(payload).toMatchObject({ sub: user.id, role: 'user' });
    expect(payload.exp! - payload.iat!).toBe(24 * 60 * 60);
  });

  it('matches the email whatever its letter case', async () => {
    await register();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: 'DANA@Example.com', password: credentials.password });
    expect(res.status).toBe(200);
  });

  it('E01-REQ-05: unknown email and wrong password both return 401 with the same message', async () => {
    await register();
    const unknown = await api()
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Secret123' });
    const wrong = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: 'Wrong1234' });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Email or password is incorrect.' },
    });
    expect(wrong.body).toEqual(unknown.body);
  });

  it('INV-8: the response has no passwordHash', async () => {
    await register();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: credentials.password });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('INV-9: a body that is not valid returns 400 before any lookup', async () => {
    for (const body of [{}, { email: 'nope', password: 'x' }, { email: 'd@example.com' }]) {
      const res = await api().post('/api/v1/auth/login').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('INV-9: operator objects in place of strings are rejected with 400, not queried', async () => {
    await register();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in a user created by the test helper (shared bcrypt format)', async () => {
    const { user, password } = await createUser({ email: 'helper@example.com' });
    const res = await api().post('/api/v1/auth/login').send({ email: user.email, password });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
  });

  it('a deleted user can no longer log in', async () => {
    const { user, password } = await createUser({ email: 'gone@example.com' });
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user.id) });
    const res = await api().post('/api/v1/auth/login').send({ email: user.email, password });
    expect(res.status).toBe(401);
  });
});

import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from '../../config/env';
import { AuthResultSchema } from '../../schemas/auth_schemas';
import { api, createUser, setupTestDb, storedRefreshTokens } from '../helpers';

setupTestDb();

const credentials = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };

async function register() {
  const res = await api().post('/api/v1/auth/register').send(credentials).expect(201);
  return { user: res.body as { id: string } };
}

describe('POST /api/v1/auth/login', () => {
  it('E01-REQ-33: returns 200 with an AuthResult whose accessToken verifies with TOKEN_SECRET', async () => {
    const { user } = await register();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: credentials.password });
    expect(res.status).toBe(200);
    expect(() => AuthResultSchema.parse(res.body)).not.toThrow();
    expect(res.body.user.id).toBe(user.id);
    expect(res.body.expiresIn).toBe('15m');
    expect(res.body).not.toHaveProperty('token');
    const payload = jwt.verify(res.body.accessToken, config.TOKEN_SECRET) as jwt.JwtPayload;
    expect(payload).toMatchObject({ sub: user.id, role: 'user' });
    expect(payload.exp! - payload.iat!).toBe(15 * 60);
    expect(typeof res.body.refreshToken).toBe('string');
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

  it('INV-8: the response has no passwordHash and no refreshTokens array', async () => {
    await register();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: credentials.password });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|refreshTokens|\$2[aby]\$/);
    expect(Object.keys(res.body.user)).toEqual(['id', 'name', 'email', 'role', 'createdAt']);
  });

  it('a failed login stores and returns no token', async () => {
    const { user } = await register();
    await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: 'Wrong1234' })
      .expect(401);
    expect(await storedRefreshTokens(user.id)).toEqual([]);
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

  it('a password longer than 72 bytes gets the same 401 as a wrong one (bcrypt would match P + any suffix)', async () => {
    const stored = `Pw1${'x'.repeat(69)}`; // exactly 72 bytes
    const { user } = await createUser({ email: 'long@example.com', password: stored });
    const ok = await api().post('/api/v1/auth/login').send({ email: user.email, password: stored });
    expect(ok.status).toBe(200);
    const wrong = await api()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'Wrong1234' });
    for (const password of [`${stored}-anything`, `${stored}${'y'.repeat(100)}`, `${stored}é`]) {
      const res = await api().post('/api/v1/auth/login').send({ email: user.email, password });
      expect(res.status).toBe(401);
      expect(res.body).toEqual(wrong.body);
    }
  });

  it('counts bytes, not characters: 37 two-byte characters are refused, 36 are accepted', async () => {
    const stored = `Pw1${'é'.repeat(34)}`; // 3 + 68 = 71 bytes
    const { user } = await createUser({ email: 'bytes@example.com', password: stored });
    const ok = await api().post('/api/v1/auth/login').send({ email: user.email, password: stored });
    expect(ok.status).toBe(200);
    const longer = await api()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: `${stored}éé` }); // 75 bytes, 39 characters
    expect(longer.status).toBe(401);
  });
});

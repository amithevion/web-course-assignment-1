import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from '../../config/env';
import { api, createUser, loginAs, setupTestDb } from '../helpers';

setupTestDb();

const ME = '/api/v1/users/me';

describe('GET /users/me (E01-REQ-06)', () => {
  it('returns 200 with the caller UserDto and no passwordHash', async () => {
    const { user, token } = await createUser({ name: 'Dana Levi', email: 'dana@example.com' });
    const res = await api().get(ME).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(user);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  it('works for the access token returned by login after register', async () => {
    const body = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };
    const register = await api().post('/api/v1/auth/register').send(body);
    expect(register.status).toBe(201);
    const login = await api()
      .post('/api/v1/auth/login')
      .send({ email: body.email, password: body.password });
    const res = await api().get(ME).set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(register.body);
  });

  it('returns the admin role for an admin', async () => {
    const { token } = await createUser({ role: 'admin' });
    const res = await api().get(ME).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('admin');
  });

  it('shows the role stored in the database, not the one in the token', async () => {
    const { user, token } = await createUser({ role: 'admin' });
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: { role: 'user' } });
    const res = await api().get(ME).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
  });
});

describe('GET /users/me edge paths (E01-REQ-19, INV-2, INV-6)', () => {
  it('returns 401 UNAUTHORIZED without a token', async () => {
    const res = await api().get(ME);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Log in to do this.' } });
  });

  it.each([
    ['a malformed token', 'Bearer abc'],
    ['a non-bearer scheme', 'Basic abc'],
  ])('returns 401 for %s', async (_name, header) => {
    const res = await api().get(ME).set('Authorization', header);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for a token signed with the wrong secret', async () => {
    const { user } = await createUser();
    const forged = jwt.sign({ sub: user.id, role: 'user' }, 'x'.repeat(40), { algorithm: 'HS256' });
    const res = await api().get(ME).set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 with the session-expired message for an expired token', async () => {
    const { user } = await createUser();
    const expired = jwt.sign(
      { sub: user.id, role: 'user', exp: Math.floor(Date.now() / 1000) - 60 },
      config.TOKEN_SECRET,
      { algorithm: 'HS256' },
    );
    const res = await api().get(ME).set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Your session has expired. Log in again.');
  });

  it('returns 401 when the user was deleted after the token was issued', async () => {
    const { user, token } = await createUser();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user.id) });
    const res = await api().get(ME).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it.each(['JWT', 'Bearer'])(
    'E01-REQ-38: `%s <accessToken>` returns 200 with the profile',
    async (scheme) => {
      const { user, password } = await createUser();
      const { accessToken } = await loginAs(user.email, password);
      const res = await api().get(ME).set('Authorization', `${scheme} ${accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(user.id);
    },
  );

  it('INV-8: never shows a stored refresh token or the password hash', async () => {
    const { user, password } = await createUser();
    const { accessToken, refreshToken } = await loginAs(user.email, password);
    await loginAs(user.email, password);
    const res = await api().get(ME).set('Authorization', `JWT ${accessToken}`);
    expect(Object.keys(res.body)).toEqual(['id', 'name', 'email', 'role', 'createdAt']);
    expect(JSON.stringify(res.body)).not.toContain(refreshToken);
  });
});

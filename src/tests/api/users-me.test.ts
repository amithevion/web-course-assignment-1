import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { api, createUser, loginAs, setupTestDb } from '../helpers';

setupTestDb();

const ME = '/users/me';

describe('GET /users/me (E01-REQ-06)', () => {
  it('returns 200 with the caller user document and no password', async () => {
    const { user, token } = await createUser({ name: 'Dana Levi', email: 'dana@example.com' });
    const res = await api().get(ME).set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      _id: user._id,
      name: 'Dana Levi',
      email: 'dana@example.com',
      role: 'user',
    });
    expect(JSON.stringify(res.body)).not.toContain('password');
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  it('works for the access token returned by login after register', async () => {
    const body = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };
    const register = await api().post('/auth/register').send(body);
    expect(register.status).toBe(200);
    const login = await api()
      .post('/auth/login')
      .send({ email: body.email, password: body.password });
    const res = await api().get(ME).set('Authorization', `JWT ${login.body.accessToken}`);
    expect(res.status).toBe(200);
    // Logging in saves the refresh token, and every save of a user moves `__v` (optimisticConcurrency).
    expect(res.body).toEqual({ ...register.body, __v: 1 });
  });

  it('returns the admin role for an admin', async () => {
    const { token } = await createUser({ role: 'admin' });
    const res = await api().get(ME).set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('admin');
  });

  it('shows the role stored in the database, not the one in the token', async () => {
    const { user, token } = await createUser({ role: 'admin' });
    await mongoose.connection
      .collection('users')
      .updateOne({ _id: new mongoose.Types.ObjectId(user._id) }, { $set: { role: 'user' } });
    const res = await api().get(ME).set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
  });
});

describe('GET /users/me edge paths (E01-REQ-19, INV-2, INV-6)', () => {
  it('returns 401 Unauthorized without a token', async () => {
    const res = await api().get(ME);
    expect(res.status).toBe(401);
    expect(res.text).toBe('Unauthorized');
  });

  it.each([
    ['a malformed token', 'JWT abc', 'jwt malformed'],
    ['a header whose second word is not a token', 'Basic abc', 'jwt malformed'],
  ])('returns 403 for %s', async (_name, header, message) => {
    const res = await api().get(ME).set('Authorization', header);
    expect(res.status).toBe(403);
    expect(res.text).toBe(message);
  });

  it('returns 403 for a token signed with the wrong secret', async () => {
    const { user } = await createUser();
    const forged = jwt.sign({ _id: user._id }, 'x'.repeat(40), { algorithm: 'HS256' });
    const res = await api().get(ME).set('Authorization', `JWT ${forged}`);
    expect(res.status).toBe(403);
    expect(res.text).toBe('invalid signature');
  });

  it('returns 403 jwt expired for an expired token', async () => {
    const { user } = await createUser();
    const expired = jwt.sign(
      { _id: user._id, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.ACCESS_TOKEN_SECRET as string,
      { algorithm: 'HS256' },
    );
    const res = await api().get(ME).set('Authorization', `JWT ${expired}`);
    expect(res.status).toBe(403);
    expect(res.text).toBe('jwt expired');
  });

  it('returns 403 when the user was deleted after the token was issued', async () => {
    const { user, token } = await createUser();
    await mongoose.connection
      .collection('users')
      .deleteOne({ _id: new mongoose.Types.ObjectId(user._id) });
    const res = await api().get(ME).set('Authorization', `JWT ${token}`);
    expect(res.status).toBe(403);
  });

  it.each(['JWT', 'Bearer'])(
    'E01-REQ-38: `%s <accessToken>` returns 200 with the profile',
    async (scheme) => {
      const { user, password } = await createUser();
      const { accessToken } = await loginAs(user.email, password);
      const res = await api().get(ME).set('Authorization', `${scheme} ${accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body._id).toBe(user._id);
    },
  );

  it('INV-8: never shows a stored refresh token or the password hash', async () => {
    const { user, password } = await createUser();
    const { accessToken, refreshToken } = await loginAs(user.email, password);
    await loginAs(user.email, password);
    const res = await api().get(ME).set('Authorization', `JWT ${accessToken}`);
    expect(Object.keys(res.body).sort()).toEqual(
      ['__v', '_id', 'createdAt', 'email', 'name', 'role', 'updatedAt'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain(refreshToken);
  });
});

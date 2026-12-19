import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { api, createUser, insertMovie, setupTestDb, TEST_PASSWORD, withContext } from '../helpers';

setupTestDb();

describe('test helpers', () => {
  it('createUser inserts a user and signs a token that verifies', async () => {
    const { user, token } = await createUser({ role: 'admin' });
    expect(user.role).toBe('admin');
    const payload = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET as string) as jwt.JwtPayload;
    expect(payload._id).toBe(user._id);
    expect(payload).not.toHaveProperty('role');
    const stored = await mongoose.connection.collection('users').findOne({ email: user.email });
    expect(stored?.role).toBe('admin');
    expect(await bcrypt.compare(TEST_PASSWORD, stored?.password as string)).toBe(true);
  });

  it('createUser defaults to the user role and unique emails', async () => {
    const a = await createUser();
    const b = await createUser();
    expect(a.user.role).toBe('user');
    expect(a.user.email).not.toBe(b.user.email);
  });

  it('createUser can set a custom password', async () => {
    const { user, password } = await createUser({ password: 'Another1pass' });
    const stored = await mongoose.connection.collection('users').findOne({ email: user.email });
    expect(password).toBe('Another1pass');
    expect(await bcrypt.compare('Another1pass', stored?.password as string)).toBe(true);
  });

  it('insertMovie applies overrides', async () => {
    const movie = await insertMovie({ title: 'Override', genres: ['Comedy'] });
    expect(movie.title).toBe('Override');
    expect(movie.genres).toEqual(['Comedy']);
  });

  it('clears every collection before each test (part 1: write)', async () => {
    await insertMovie();
    await createUser();
    expect(await mongoose.connection.collection('movies').countDocuments()).toBe(1);
  });

  it('clears every collection before each test (part 2: empty again)', async () => {
    expect(await mongoose.connection.collection('movies').countDocuments()).toBe(0);
    expect(await mongoose.connection.collection('users').countDocuments()).toBe(0);
  });

  it('api() talks to the app from appPromise', async () => {
    const res = await api().get('/health');
    expect(res.status).toBe(200);
  });

  it('withContext returns what the check returns and puts the context in front of a failure', async () => {
    await expect(withContext('step 1', async () => 5)).resolves.toBe(5);
    await expect(
      withContext('step 2', () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('step 2: boom');
    await expect(
      withContext('step 3', () => {
        throw 'plain';
      }),
    ).rejects.toThrow('step 3: plain');
  });
});

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/env.js';
import { api, createUser, insertMovie, setupTestDb, TEST_PASSWORD } from '../helpers/index.js';

setupTestDb();

describe('test helpers', () => {
  it('createUser inserts a user and signs a token that verifies', async () => {
    const { user, token } = await createUser({ role: 'admin' });
    expect(user.role).toBe('admin');
    const payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload;
    expect(payload.sub).toBe(user.id);
    expect(payload.role).toBe('admin');
    const stored = await mongoose.connection.collection('users').findOne({ email: user.email });
    expect(stored?.role).toBe('admin');
    expect(await bcrypt.compare(TEST_PASSWORD, stored?.passwordHash as string)).toBe(true);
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
    expect(await bcrypt.compare('Another1pass', stored?.passwordHash as string)).toBe(true);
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

  it('api() talks to createApp()', async () => {
    const res = await api().get('/health');
    expect(res.status).toBe(200);
  });
});

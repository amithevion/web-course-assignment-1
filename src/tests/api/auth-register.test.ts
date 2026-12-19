import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { UserSchema } from '../../contracts/schemas';
import { api, setupTestDb } from '../helpers';

setupTestDb();

const valid = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };
const users = () => mongoose.connection.collection('users');

describe('POST /auth/register', () => {
  it('E01-REQ-39: creates a user and returns 200 with the saved user document and no tokens', async () => {
    const res = await api().post('/auth/register').send(valid);
    expect(res.status).toBe(200);
    expect(() => UserSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ name: 'Dana Levi', email: 'dana@example.com', role: 'user' });
    expect(Object.keys(res.body).sort()).toEqual(
      ['__v', '_id', 'createdAt', 'email', 'name', 'role', 'updatedAt'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toMatch(/token|expiresIn/i);
  });

  it('E01-REQ-39: stores no refresh token; the user logs in to get one', async () => {
    await api().post('/auth/register').send(valid).expect(200);
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?.refresh_tokens ?? []).toEqual([]);
  });

  it('E01-REQ-01: the returned user id is the stored document id', async () => {
    const res = await api().post('/auth/register').send(valid);
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?._id.toHexString()).toBe(res.body._id);
  });

  it('E01-REQ-02: a second registration with the same email returns 400 user already registered', async () => {
    await api().post('/auth/register').send(valid).expect(200);
    const res = await api()
      .post('/auth/register')
      .send({ ...valid, name: 'Other', email: 'DANA@example.com' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'user already registered' });
    expect(await users().countDocuments()).toBe(1);
  });

  it('concurrent registrations of one email produce exactly one user', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => api().post('/auth/register').send(valid)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 400, 400, 400, 400]);
    expect(await users().countDocuments()).toBe(1);
  });

  it.each([
    ['short1', 'shorter than 8'],
    ['lettersonly', 'no digit'],
    ['12345678', 'no letter'],
    ['a'.repeat(72) + '1', 'longer than 72'],
  ])(
    'E01-REQ-03: password %j (%s) returns 400 with a password message and creates nobody',
    async (password) => {
      const res = await api()
        .post('/auth/register')
        .send({ ...valid, password });
      expect(res.status).toBe(400);
      expect(res.body.status).toBe('fail');
      expect(res.body.message).toMatch(/^Password /);
      expect(await users().countDocuments()).toBe(0);
    },
  );

  it('counts bytes: a multibyte password of 73 bytes returns 400, 72 bytes returns 200', async () => {
    const tooLong = await api()
      .post('/auth/register')
      .send({ ...valid, password: 'é'.repeat(34) + 'abcd1' });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body).toEqual({
      status: 'fail',
      message: 'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
    });
    expect(await users().countDocuments()).toBe(0);
    const fits = await api()
      .post('/auth/register')
      .send({ ...valid, password: 'é'.repeat(34) + 'abc1' });
    expect(fits.status).toBe(200);
  });

  it('INV-9: reports every invalid field in one message and writes nothing', async () => {
    const res = await api().post('/auth/register').send({ name: '', email: 'nope', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('fail');
    expect(res.body.message).toContain('Name must be 1 to 60 characters.');
    expect(res.body.message).toContain('Email must be a valid email address.');
    expect(res.body.message).toContain('Password must be');
    expect(await users().countDocuments()).toBe(0);
  });

  it('returns 400 when the body is missing', async () => {
    const res = await api().post('/auth/register');
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('fail');
  });

  it('INV-10: stores role user even when the body asks for admin', async () => {
    const res = await api()
      .post('/auth/register')
      .send({ ...valid, role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?.role).toBe('user');
  });

  it('INV-7: stores a bcrypt hash and never the plain password', async () => {
    await api().post('/auth/register').send(valid).expect(200);
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?.password).toMatch(/^\$2[aby]\$10\$/);
    expect(JSON.stringify(stored)).not.toContain('Secret123');
    expect(await bcrypt.compare('Secret123', stored?.password as string)).toBe(true);
  });

  it('INV-8: the response has no password, refresh token, plain secret or bcrypt hash anywhere', async () => {
    const res = await api().post('/auth/register').send(valid);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/password|refresh_tokens|\$2[aby]\$/i);
    expect(text).not.toContain(valid.password);
  });
});

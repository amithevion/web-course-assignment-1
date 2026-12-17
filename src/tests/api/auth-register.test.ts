import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { UserDtoSchema } from '../../contracts/schemas';
import { api, setupTestDb } from '../helpers';

setupTestDb();

const valid = { name: 'Dana Levi', email: 'dana@example.com', password: 'Secret123' };
const users = () => mongoose.connection.collection('users');

describe('POST /api/v1/auth/register', () => {
  it('E01-REQ-39: creates a user and returns 201 with the UserDto and no tokens', async () => {
    const res = await api().post('/api/v1/auth/register').send(valid);
    expect(res.status).toBe(201);
    expect(() => UserDtoSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ name: 'Dana Levi', email: 'dana@example.com', role: 'user' });
    expect(Object.keys(res.body)).toEqual(['id', 'name', 'email', 'role', 'createdAt']);
    expect(JSON.stringify(res.body)).not.toMatch(/token|expiresIn/i);
  });

  it('E01-REQ-39: stores no refresh token; the user logs in to get one', async () => {
    await api().post('/api/v1/auth/register').send(valid).expect(201);
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?.refresh_tokens ?? []).toEqual([]);
  });

  it('E01-REQ-01: the returned user id is the stored document id', async () => {
    const res = await api().post('/api/v1/auth/register').send(valid);
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?._id.toHexString()).toBe(res.body.id);
  });

  it('E01-REQ-02: a second registration with the same email returns 409 CONFLICT', async () => {
    await api().post('/api/v1/auth/register').send(valid).expect(201);
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, name: 'Other', email: 'DANA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'CONFLICT', message: 'This email is already registered.' },
    });
    expect(await users().countDocuments()).toBe(1);
  });

  it('concurrent registrations of one email produce exactly one user', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => api().post('/api/v1/auth/register').send(valid)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    expect(await users().countDocuments()).toBe(1);
  });

  it.each([
    ['short1', 'shorter than 8'],
    ['lettersonly', 'no digit'],
    ['12345678', 'no letter'],
    ['a'.repeat(72) + '1', 'longer than 72'],
  ])(
    'E01-REQ-03: password %j (%s) returns 400 with a password detail and creates nobody',
    async (password) => {
      const res = await api()
        .post('/api/v1/auth/register')
        .send({ ...valid, password });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBe('Request is invalid.');
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain('password');
      expect(await users().countDocuments()).toBe(0);
    },
  );

  it('counts bytes: a multibyte password of 73 bytes returns 400, 72 bytes returns 201', async () => {
    const tooLong = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, password: 'é'.repeat(34) + 'abcd1' });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.details).toEqual([
      {
        path: 'password',
        message:
          'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
      },
    ]);
    expect(await users().countDocuments()).toBe(0);
    const fits = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, password: 'é'.repeat(34) + 'abc1' });
    expect(fits.status).toBe(201);
  });

  it('INV-9: reports one detail per invalid field and writes nothing', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ name: '', email: 'nope', password: 'x' });
    expect(res.status).toBe(400);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password']));
    expect(await users().countDocuments()).toBe(0);
  });

  it('returns 400 when the body is missing', async () => {
    const res = await api().post('/api/v1/auth/register');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('INV-10: stores role user even when the body asks for admin', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.role).toBe('user');
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?.role).toBe('user');
  });

  it('INV-7: stores a bcrypt hash and never the plain password', async () => {
    await api().post('/api/v1/auth/register').send(valid).expect(201);
    const stored = await users().findOne({ email: 'dana@example.com' });
    expect(stored?.password).toMatch(/^\$2[aby]\$10\$/);
    expect(JSON.stringify(stored)).not.toContain('Secret123');
    expect(await bcrypt.compare('Secret123', stored?.password as string)).toBe(true);
  });

  it('INV-8: the response has no password, refresh token, plain secret or bcrypt hash anywhere', async () => {
    const res = await api().post('/api/v1/auth/register').send(valid);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/password|refresh_tokens|\$2[aby]\$/i);
    expect(text).not.toContain(valid.password);
  });
});

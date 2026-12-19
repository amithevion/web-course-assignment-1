import bcrypt from 'bcrypt';
import User from '../../models/user_model';
import { createUser, verifyCredentials } from '../../services/user_service';
import mongoose from 'mongoose';
import appPromise from '../../app';

beforeAll(async () => {
  await appPromise;
  await Promise.all([User.init()]);
  await Promise.all([User.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([User.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

const dana = {
  name: 'Dana',
  email: 'dana@example.com',
  password: 'Secret123',
  role: 'user' as const,
};

/** The stored document of the only user, with its hash. */
const stored = () => User.findOne().select('+password').lean();

/** What a successful `createUser` gives back. */
async function created(input: Parameters<typeof createUser>[0] = dana) {
  const result = await createUser(input);
  if ('error' in result) throw new Error(result.error);
  return result.user;
}

describe('user service', () => {
  test('createUser stores a bcrypt hash, never the plain password (INV-7)', async () => {
    await createUser(dana);
    const { password } = (await stored())!;
    expect(password).not.toContain('Secret123');
    expect(password).toMatch(/^\$2[aby]\$10\$/);
    expect(await bcrypt.compare('Secret123', password)).toBe(true);
  });

  test('createUser returns the saved document with _id and __v, without the hash or the tokens (INV-8)', async () => {
    const user = await created({ ...dana, role: 'admin' });
    const doc = (await stored())!;
    expect(user).toEqual({
      _id: doc._id,
      name: 'Dana',
      email: 'dana@example.com',
      role: 'admin',
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      __v: 0,
    });
    expect(JSON.stringify(user)).not.toContain('password');
    expect(JSON.stringify(user)).not.toContain('refresh_tokens');
  });

  test('createUser answers a taken email with { error } and stores nothing more', async () => {
    await createUser({ ...dana, name: 'D', email: 'a@example.com' });
    const second = await createUser({ ...dana, name: 'D', email: 'a@example.com' });
    expect(second).toEqual({ error: 'user already registered' });
    expect(await User.countDocuments()).toBe(1);
  });

  test('createUser maps the unique index to the same error when two registrations race', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => createUser({ ...dana, email: 'race@example.com' })),
    );
    expect(results.filter((result) => 'user' in result)).toHaveLength(1);
    expect(results.filter((result) => 'error' in result)).toEqual(
      Array(4).fill({ error: 'user already registered' }),
    );
    expect(await User.countDocuments()).toBe(1);
  });

  test('createUser refuses a password over 72 bytes, for callers that skip the HTTP schema', async () => {
    const tooLong = 'é'.repeat(34) + 'abcd1'; // 73 bytes, 39 characters
    const result = await createUser({ ...dana, password: tooLong });
    expect(result).toEqual({
      error: 'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
    });
    expect(await User.countDocuments()).toBe(0);
  });

  test('createUser passes any other save error on, so the handler can answer it', async () => {
    const failure = new Error('database down');
    const save = jest.spyOn(User.prototype, 'save').mockRejectedValueOnce(failure);
    await expect(createUser(dana)).rejects.toBe(failure);
    save.mockRestore();
  });

  test('createUser accepts a password of exactly 72 bytes', async () => {
    const password = 'é'.repeat(34) + 'abc1';
    await expect(createUser({ ...dana, password })).resolves.toMatchObject({
      user: { email: 'dana@example.com' },
    });
  });

  test('verifyCredentials returns the id and role for the right password', async () => {
    const user = await created();
    const found = await verifyCredentials('dana@example.com', 'Secret123');
    expect(found).toEqual({ _id: String(user._id), role: 'user' });
    expect(JSON.stringify(found)).not.toContain('password');
  });

  test('verifyCredentials looks the email up trimmed and lowercased', async () => {
    await createUser(dana);
    expect(await verifyCredentials('  Dana@Example.COM ', 'Secret123')).not.toBeNull();
  });

  test('verifyCredentials returns null for a wrong password and for an unknown email', async () => {
    await createUser(dana);
    expect(await verifyCredentials('dana@example.com', 'Wrong1234')).toBeNull();
    expect(await verifyCredentials('nobody@example.com', 'Secret123')).toBeNull();
  });

  test('still runs a bcrypt comparison when the email is unknown (no timing shortcut)', async () => {
    const compare = jest.spyOn(bcrypt, 'compare');
    await verifyCredentials('nobody@example.com', 'Secret123');
    expect(compare).toHaveBeenCalledTimes(1);
    compare.mockRestore();
  });
});

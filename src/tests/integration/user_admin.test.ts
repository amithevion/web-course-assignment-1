import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { userAdmin } from '../../services/user_service';
import appPromise from '../../app';
import User from '../../models/user_model';
import { signAccessToken } from '../../services/token_service';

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

let counter = 0;

async function addUser(
  options: { role?: 'user' | 'admin'; name?: string; email?: string; createdAt?: Date } = {},
) {
  counter += 1;
  const role = options.role ?? 'user';
  const now = options.createdAt ?? new Date();
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    name: options.name ?? `Test User ${counter}`,
    email: (options.email ?? `user-${counter}@example.com`).toLowerCase(),
    password: 'not-a-real-hash',
    role,
    createdAt: now,
    updatedAt: now,
    __v: 0,
  };
  await mongoose.connection.collection('users').insertOne(doc);
  const user = {
    _id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    role,
    createdAt: now.toISOString(),
  };
  return { user, token: signAccessToken(user._id) };
}

const unknownId = () => new mongoose.Types.ObjectId().toHexString();

describe('UserAdmin (pair contract 3.4)', () => {
  test('list returns every user as stored (no hash, no tokens), oldest first', async () => {
    const base = Date.now() - 60_000;
    for (const [email, offset] of [
      ['c@example.com', 3000],
      ['a@example.com', 1000],
      ['b@example.com', 2000],
    ] as const) {
      await addUser({ email, createdAt: new Date(base + offset) });
    }
    const { users, total } = await userAdmin.list({ page: 1, limit: 20 });
    expect(total).toBe(3);
    expect(users.map((user) => user.email)).toEqual([
      'a@example.com',
      'b@example.com',
      'c@example.com',
    ]);
    expect(Object.keys(users[0]!).sort()).toEqual([
      '__v',
      '_id',
      'createdAt',
      'email',
      'name',
      'role',
      'updatedAt',
    ]);
  });

  test('list returns only the asked page and the total', async () => {
    for (const email of ['a@example.com', 'b@example.com', 'c@example.com']) {
      await addUser({ email, createdAt: new Date(Date.now() + email.charCodeAt(0) * 1000) });
    }
    const { users, total } = await userAdmin.list({ page: 2, limit: 2 });
    expect(users.map((user) => user.email)).toEqual(['c@example.com']);
    expect(total).toBe(3);
  });

  test('list of an empty collection is an empty page', async () => {
    expect(await userAdmin.list({ page: 1, limit: 20 })).toEqual({ users: [], total: 0 });
  });

  test('setRole saves the role and returns the updated UserDto', async () => {
    const { user } = await addUser({ role: 'user' });
    const updated = await userAdmin.setRole(user._id, 'admin');
    expect(updated).toMatchObject({ email: user.email, role: 'admin' });
    expect(String(updated?._id)).toBe(user._id);
    expect(updated).not.toHaveProperty('password');
    const stored = await mongoose.connection
      .collection('users')
      .findOne({ _id: new mongoose.Types.ObjectId(user._id) });
    expect(stored?.role).toBe('admin');
  });

  test('setRole of an unknown or malformed id returns null', async () => {
    for (const id of [unknownId(), 'nope']) {
      expect(await userAdmin.setRole(id, 'admin')).toBeNull();
    }
  });

  test('remove deletes the user document', async () => {
    const { user } = await addUser();
    await expect(userAdmin.remove(user._id)).resolves.toBe(true);
    expect(await userAdmin.exists(user._id)).toBe(false);
  });

  test('remove of an unknown or malformed id returns false', async () => {
    for (const id of [unknownId(), 'nope']) {
      expect(await userAdmin.remove(id)).toBe(false);
    }
  });

  test('exists is true for a stored user and false otherwise', async () => {
    const { user } = await addUser();
    expect(await userAdmin.exists(user._id)).toBe(true);
    expect(await userAdmin.exists(unknownId())).toBe(false);
    expect(await userAdmin.exists('nope')).toBe(false);
  });

  test('createUser stores a bcrypt-hashed user with the given role and returns the saved user', async () => {
    const result = await userAdmin.createUser({
      name: 'Admin',
      email: 'Admin@Example.com',
      password: 'Secret123',
      role: 'admin',
    });
    if (!('user' in result)) throw new Error(result.error);
    const dto = result.user;
    expect(dto).toMatchObject({ name: 'Admin', email: 'admin@example.com', role: 'admin' });
    expect(dto).not.toHaveProperty('password');
    const stored = await mongoose.connection.collection('users').findOne({ _id: dto._id });
    expect(stored?.password).toMatch(/^\$2[aby]\$/);
    expect(stored?.password).not.toContain('Secret123');
    expect(await bcrypt.compare('Secret123', stored?.password as string)).toBe(true);
  });

  test('createUser rejects a password over 72 bytes before hashing or storing', async () => {
    const input = {
      name: 'Admin',
      email: 'admin@example.com',
      password: `Aa1${'é'.repeat(35)}`, // 38 characters, 73 bytes
      role: 'admin' as const,
    };
    expect(await userAdmin.createUser(input)).toEqual({
      error: 'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
      status: 400,
    });
    expect(await mongoose.connection.collection('users').countDocuments()).toBe(0);
  });

  test('createUser with a registered email returns { error, status 409 }', async () => {
    const input = {
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user' as const,
    };
    await userAdmin.createUser(input);
    expect(await userAdmin.createUser({ ...input, email: 'DANA@example.com' })).toEqual({
      error: 'user already registered',
      status: 409,
    });
  });
});

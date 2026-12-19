import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { userAdmin } from '../../services/user_service';
import { createUser, setupTestDb } from '../helpers';

setupTestDb();

const unknownId = () => new mongoose.Types.ObjectId().toHexString();

describe('UserAdmin (pair contract 3.4)', () => {
  it('list returns every user as stored (no hash, no tokens), oldest first', async () => {
    // Inserted newest first, so only the sort puts them in order.
    const base = Date.now() - 60_000;
    for (const [email, offset] of [
      ['c@example.com', 3000],
      ['a@example.com', 1000],
      ['b@example.com', 2000],
    ] as const) {
      await createUser({ email, createdAt: new Date(base + offset) });
    }
    const users = await userAdmin.list();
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

  it('list of an empty collection is an empty array', async () => {
    expect(await userAdmin.list()).toEqual([]);
  });

  it('setRole saves the role and returns the updated UserDto', async () => {
    const { user } = await createUser({ role: 'user' });
    const updated = await userAdmin.setRole(user._id, 'admin');
    expect(updated).toMatchObject({ email: user.email, role: 'admin' });
    expect(String(updated?._id)).toBe(user._id);
    expect(updated).not.toHaveProperty('password');
    const stored = await mongoose.connection
      .collection('users')
      .findOne({ _id: new mongoose.Types.ObjectId(user._id) });
    expect(stored?.role).toBe('admin');
  });

  it('setRole of an unknown or malformed id returns null', async () => {
    for (const id of [unknownId(), 'nope']) {
      expect(await userAdmin.setRole(id, 'admin')).toBeNull();
    }
  });

  it('remove deletes the user document', async () => {
    const { user } = await createUser();
    await expect(userAdmin.remove(user._id)).resolves.toBe(true);
    expect(await userAdmin.exists(user._id)).toBe(false);
  });

  it('remove of an unknown or malformed id returns false', async () => {
    for (const id of [unknownId(), 'nope']) {
      expect(await userAdmin.remove(id)).toBe(false);
    }
  });

  it('exists is true for a stored user and false otherwise', async () => {
    const { user } = await createUser();
    expect(await userAdmin.exists(user._id)).toBe(true);
    expect(await userAdmin.exists(unknownId())).toBe(false);
    expect(await userAdmin.exists('nope')).toBe(false);
  });

  it('createUser stores a bcrypt-hashed user with the given role and returns the saved user', async () => {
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

  it('createUser rejects a password over 72 bytes before hashing or storing', async () => {
    const input = {
      name: 'Admin',
      email: 'admin@example.com',
      password: `Aa1${'é'.repeat(35)}`, // 38 characters, 73 bytes
      role: 'admin' as const,
    };
    expect(await userAdmin.createUser(input)).toEqual({
      error: 'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.',
    });
    expect(await mongoose.connection.collection('users').countDocuments()).toBe(0);
  });

  it('createUser with a registered email returns { error }', async () => {
    const input = {
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user' as const,
    };
    await userAdmin.createUser(input);
    expect(await userAdmin.createUser({ ...input, email: 'DANA@example.com' })).toEqual({
      error: 'user already registered',
    });
  });
});

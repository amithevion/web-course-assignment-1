import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError, ValidationError } from '../../src/common/errors/index.js';
import { userAdmin } from '../../src/modules/users/user-admin.js';
import { createUser, setupTestDb } from '../helpers/index.js';

setupTestDb();

const unknownId = () => new mongoose.Types.ObjectId().toHexString();
const paging = (page: number, limit: number) => ({ page, limit, skip: (page - 1) * limit });

describe('UserAdmin (pair contract 3.4)', () => {
  it('list returns a Page of UserDto without the hash, oldest first', async () => {
    // Inserted newest first, so only the sort puts them in order.
    const base = Date.now() - 60_000;
    for (const [email, offset] of [
      ['c@example.com', 3000],
      ['a@example.com', 1000],
      ['b@example.com', 2000],
    ] as const) {
      await createUser({ email, createdAt: new Date(base + offset) });
    }
    const page = await userAdmin.list(paging(1, 2));
    expect(page.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(page.data.map((user) => user.email)).toEqual(['a@example.com', 'b@example.com']);
    expect(Object.keys(page.data[0]!).sort()).toEqual(['createdAt', 'email', 'id', 'name', 'role']);
    const second = await userAdmin.list(paging(2, 2));
    expect(second.data.map((user) => user.email)).toEqual(['c@example.com']);
  });

  it('list computes the offset from page and limit, not from the caller skip', async () => {
    const base = Date.now() - 60_000;
    for (const n of [1, 2, 3]) {
      await createUser({ email: `u${n}@example.com`, createdAt: new Date(base + n * 1000) });
    }
    const page = await userAdmin.list({ page: 2, limit: 2, skip: 0 });
    expect(page.data.map((user) => user.email)).toEqual(['u3@example.com']);
    expect(page.meta.page).toBe(2);
  });

  it('list of an empty collection has total 0', async () => {
    const page = await userAdmin.list(paging(1, 20));
    expect(page).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  });

  it('setRole saves the role and returns the updated UserDto', async () => {
    const { user } = await createUser({ role: 'user' });
    const updated = await userAdmin.setRole(user.id, 'admin');
    expect(updated).toMatchObject({ id: user.id, email: user.email, role: 'admin' });
    expect(updated).not.toHaveProperty('passwordHash');
    const stored = await mongoose.connection
      .collection('users')
      .findOne({ _id: new mongoose.Types.ObjectId(user.id) });
    expect(stored?.role).toBe('admin');
  });

  it('setRole of an unknown or malformed id throws NotFoundError "User not found."', async () => {
    for (const id of [unknownId(), 'nope']) {
      await expect(userAdmin.setRole(id, 'admin')).rejects.toThrow(
        new NotFoundError('User not found.'),
      );
    }
  });

  it('remove deletes the user document', async () => {
    const { user } = await createUser();
    await expect(userAdmin.remove(user.id)).resolves.toBeUndefined();
    expect(await userAdmin.exists(user.id)).toBe(false);
  });

  it('remove of an unknown or malformed id throws NotFoundError "User not found."', async () => {
    for (const id of [unknownId(), 'nope']) {
      await expect(userAdmin.remove(id)).rejects.toThrow(new NotFoundError('User not found.'));
    }
  });

  it('exists is true for a stored user and false otherwise', async () => {
    const { user } = await createUser();
    expect(await userAdmin.exists(user.id)).toBe(true);
    expect(await userAdmin.exists(unknownId())).toBe(false);
    expect(await userAdmin.exists('nope')).toBe(false);
  });

  it('createUser stores a bcrypt-hashed user with the given role and returns a UserDto', async () => {
    const dto = await userAdmin.createUser({
      name: 'Admin',
      email: 'Admin@Example.com',
      password: 'Secret123',
      role: 'admin',
    });
    expect(dto).toMatchObject({ name: 'Admin', email: 'admin@example.com', role: 'admin' });
    expect(dto).not.toHaveProperty('passwordHash');
    const stored = await mongoose.connection
      .collection('users')
      .findOne({ _id: new mongoose.Types.ObjectId(dto.id) });
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored?.passwordHash).not.toContain('Secret123');
    expect(await bcrypt.compare('Secret123', stored?.passwordHash as string)).toBe(true);
  });

  it('createUser rejects a password over 72 bytes before hashing or storing', async () => {
    const input = {
      name: 'Admin',
      email: 'admin@example.com',
      password: `Aa1${'é'.repeat(35)}`, // 38 characters, 73 bytes
      role: 'admin' as const,
    };
    await expect(userAdmin.createUser(input)).rejects.toThrow(ValidationError);
    expect(await mongoose.connection.collection('users').countDocuments()).toBe(0);
  });

  it('createUser with a registered email throws ConflictError', async () => {
    const input = {
      name: 'Dana',
      email: 'dana@example.com',
      password: 'Secret123',
      role: 'user' as const,
    };
    await userAdmin.createUser(input);
    await expect(userAdmin.createUser({ ...input, email: 'DANA@example.com' })).rejects.toThrow(
      ConflictError,
    );
  });
});

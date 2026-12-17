import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../src/common/errors/index.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createUserRepository } from '../../src/modules/users/user.repository.js';
import { setupTestDb } from '../helpers/index.js';

setupTestDb();

const repository = createUserRepository();
const input = {
  name: 'Dana Levi',
  email: 'dana@example.com',
  passwordHash: '$2b$04$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234',
  role: 'user' as const,
};

describe('user repository and model', () => {
  it('creates a user and returns the record with the hash', async () => {
    const record = await repository.create(input);
    expect(record).toMatchObject({ name: 'Dana Levi', email: 'dana@example.com', role: 'user' });
    expect(record.id).toMatch(/^[0-9a-f]{24}$/);
    expect(record.createdAt).toBeInstanceOf(Date);
    expect(record.passwordHash).toBe(input.passwordHash);
  });

  it('stores the email lowercased and trimmed', async () => {
    await repository.create({ ...input, email: '  Dana@Example.COM ' });
    const stored = await mongoose.connection.collection('users').findOne({});
    expect(stored?.email).toBe('dana@example.com');
  });

  it('throws ConflictError for a duplicate email, whatever the letter case', async () => {
    await repository.create(input);
    await expect(repository.create({ ...input, email: 'DANA@example.com' })).rejects.toThrow(
      new ConflictError('This email is already registered.'),
    );
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('findByEmailWithHash returns the hash and null for an unknown email', async () => {
    await repository.create(input);
    const found = await repository.findByEmailWithHash('dana@example.com');
    expect(found?.passwordHash).toBe(input.passwordHash);
    expect(await repository.findByEmailWithHash('nobody@example.com')).toBeNull();
  });

  it('never selects passwordHash by default (AD-12)', async () => {
    await repository.create(input);
    const plain = await UserModel.findOne({ email: 'dana@example.com' }).lean();
    expect(plain).not.toHaveProperty('passwordHash');
  });

  it('findRoleById returns id and role, or null for an unknown or malformed id', async () => {
    const record = await repository.create({ ...input, role: 'admin' });
    expect(await repository.findRoleById(record.id)).toEqual({ id: record.id, role: 'admin' });
    expect(await repository.findRoleById(new mongoose.Types.ObjectId().toHexString())).toBeNull();
    expect(await repository.findRoleById('nope')).toBeNull();
  });

  it('rejects a role outside user and admin', async () => {
    await expect(repository.create({ ...input, role: 'root' as never })).rejects.toThrow();
  });

  it('rejects an empty or over-long name', async () => {
    await expect(repository.create({ ...input, name: '' })).rejects.toThrow();
    await expect(repository.create({ ...input, name: 'x'.repeat(61) })).rejects.toThrow();
  });

  it('findById returns the record without the hash, or null for an unknown or malformed id', async () => {
    const record = await repository.create(input);
    expect(await repository.findById(record.id)).toMatchObject({
      id: record.id,
      email: 'dana@example.com',
    });
    expect(await repository.findById(record.id)).not.toHaveProperty('passwordHash');
    expect(await repository.findById(new mongoose.Types.ObjectId().toHexString())).toBeNull();
    expect(await repository.findById('nope')).toBeNull();
  });

  it('list returns one page oldest first plus the total', async () => {
    for (const n of [1, 2, 3]) await repository.create({ ...input, email: `u${n}@example.com` });
    const first = await repository.list(0, 2);
    expect(first.total).toBe(3);
    expect(first.items.map((user) => user.email)).toEqual(['u1@example.com', 'u2@example.com']);
    const second = await repository.list(2, 2);
    expect(second.items.map((user) => user.email)).toEqual(['u3@example.com']);
  });

  it('updateRole saves the role and returns the record; null for an unknown id', async () => {
    const record = await repository.create(input);
    const updated = await repository.updateRole(record.id, 'admin');
    expect(updated?.role).toBe('admin');
    expect((await repository.findRoleById(record.id))?.role).toBe('admin');
    expect(
      await repository.updateRole(new mongoose.Types.ObjectId().toHexString(), 'admin'),
    ).toBeNull();
    expect(await repository.updateRole('nope', 'admin')).toBeNull();
  });

  it('remove deletes only the user document and reports whether it existed', async () => {
    const record = await repository.create(input);
    expect(await repository.remove(record.id)).toBe(true);
    expect(await UserModel.countDocuments()).toBe(0);
    expect(await repository.remove(record.id)).toBe(false);
    expect(await repository.remove('nope')).toBe(false);
  });

  it('exists is true only for a stored user', async () => {
    const record = await repository.create(input);
    expect(await repository.exists(record.id)).toBe(true);
    expect(await repository.exists(new mongoose.Types.ObjectId().toHexString())).toBe(false);
    expect(await repository.exists('nope')).toBe(false);
  });
});

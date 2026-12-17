import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../src/common/errors/index.js';
import type { Role } from '../../src/contracts/dto.js';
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

  it('namesByIds maps ids to names and leaves out unknown or malformed ids', async () => {
    const dana = await repository.create(input);
    const noa = await repository.create({ ...input, name: 'Noa Katz', email: 'noa@example.com' });
    const missing = new mongoose.Types.ObjectId().toHexString();
    const names = await repository.namesByIds([dana.id, noa.id, missing, 'nope', dana.id]);
    expect(names).toEqual(
      new Map([
        [dana.id, 'Dana Levi'],
        [noa.id, 'Noa Katz'],
      ]),
    );
    expect(await repository.namesByIds([])).toEqual(new Map());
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
    // Inserted newest first, so only the sort puts them in order.
    const created = new Date('2026-01-01T00:00:00.000Z');
    for (const n of [3, 1, 2]) {
      await UserModel.collection.insertOne({
        ...input,
        email: `u${n}@example.com`,
        createdAt: new Date(created.getTime() + n * 1000),
        updatedAt: created,
      });
    }
    const first = await repository.list(0, 2);
    expect(first.total).toBe(3);
    expect(first.items.map((user) => user.email)).toEqual(['u1@example.com', 'u2@example.com']);
    const second = await repository.list(2, 2);
    expect(second.items.map((user) => user.email)).toEqual(['u3@example.com']);
  });

  it('list breaks createdAt ties by id so pages are stable', async () => {
    const at = new Date('2026-01-01T00:00:00.000Z');
    const ids = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
    for (const _id of [...ids].reverse()) {
      await UserModel.collection.insertOne({
        _id,
        ...input,
        email: `${_id.toHexString()}@example.com`,
        createdAt: at,
        updatedAt: at,
      });
    }
    const { items } = await repository.list(0, 10);
    expect(items.map((user) => user.id)).toEqual(ids.map((id) => id.toHexString()));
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

  it('updateRole rejects a role outside the enum and keeps the stored one', async () => {
    const record = await repository.create(input);
    await expect(repository.updateRole(record.id, 'root' as Role)).rejects.toThrow(/role/);
    expect((await repository.findRoleById(record.id))?.role).toBe('user');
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

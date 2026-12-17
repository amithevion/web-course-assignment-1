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
});

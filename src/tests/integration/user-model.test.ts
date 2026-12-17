import mongoose from 'mongoose';
import type { Role } from '../../contracts/dto';
import { UserModel } from '../../models/user_model';
import { findAuthUser, getUserById, userAdmin, userNamesByIds } from '../../services/user_service';
import { setupTestDb } from '../helpers';

setupTestDb();

const input = {
  name: 'Dana Levi',
  email: 'dana@example.com',
  passwordHash: '$2b$04$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234',
  role: 'user' as const,
};

/** Inserts a user through the model and returns its id as a string. */
async function insert(
  overrides: Partial<Omit<typeof input, 'role'>> & { role?: Role } = {},
): Promise<string> {
  const doc = await UserModel.create({ ...input, ...overrides });
  return doc.id as string;
}

describe('user model and user service queries', () => {
  it('creates a user and keeps the hash', async () => {
    const doc = await UserModel.create(input);
    expect(doc).toMatchObject({ name: 'Dana Levi', email: 'dana@example.com', role: 'user' });
    expect(doc.id).toMatch(/^[0-9a-f]{24}$/);
    expect(doc.createdAt).toBeInstanceOf(Date);
    expect(doc.passwordHash).toBe(input.passwordHash);
  });

  it('stores the email lowercased and trimmed', async () => {
    await insert({ email: '  Dana@Example.COM ' });
    const stored = await mongoose.connection.collection('users').findOne({});
    expect(stored?.email).toBe('dana@example.com');
  });

  it('refuses a duplicate email, whatever the letter case, with the duplicate key code', async () => {
    await insert();
    await expect(insert({ email: 'DANA@example.com' })).rejects.toMatchObject({ code: 11000 });
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('selects the hash only when asked for it', async () => {
    await insert();
    const found = await UserModel.findOne({ email: 'dana@example.com' })
      .select('+passwordHash')
      .lean();
    expect(found?.passwordHash).toBe(input.passwordHash);
    expect(await UserModel.findOne({ email: 'nobody@example.com' }).lean()).toBeNull();
  });

  it('never selects passwordHash by default (AD-12)', async () => {
    await insert();
    const plain = await UserModel.findOne({ email: 'dana@example.com' }).lean();
    expect(plain).not.toHaveProperty('passwordHash');
  });

  it('findAuthUser returns id and role, or null for an unknown or malformed id', async () => {
    const id = await insert({ role: 'admin' });
    expect(await findAuthUser(id)).toEqual({ id, role: 'admin' });
    expect(await findAuthUser(new mongoose.Types.ObjectId().toHexString())).toBeNull();
    expect(await findAuthUser('nope')).toBeNull();
  });

  it('userNamesByIds maps ids to names and leaves out unknown or malformed ids', async () => {
    const danaId = await insert();
    const noaId = await insert({ name: 'Noa Katz', email: 'noa@example.com' });
    const missing = new mongoose.Types.ObjectId().toHexString();
    const names = await userNamesByIds([danaId, noaId, missing, 'nope', danaId]);
    expect(names).toEqual(
      new Map([
        [danaId, 'Dana Levi'],
        [noaId, 'Noa Katz'],
      ]),
    );
    expect(await userNamesByIds([])).toEqual(new Map());
  });

  it('rejects a role outside user and admin', async () => {
    await expect(insert({ role: 'root' as never })).rejects.toThrow();
  });

  it('rejects an empty or over-long name', async () => {
    await expect(insert({ name: '' })).rejects.toThrow();
    await expect(insert({ name: 'x'.repeat(61) })).rejects.toThrow();
  });

  it('a stored user maps to a UserDto without the hash, or null for an unknown or malformed id', async () => {
    const id = await insert();
    expect(await getUserById(id)).toMatchObject({ id, email: 'dana@example.com' });
    expect(await getUserById(id)).not.toHaveProperty('passwordHash');
    expect(await getUserById(new mongoose.Types.ObjectId().toHexString())).toBeNull();
    expect(await getUserById('nope')).toBeNull();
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
    const first = await userAdmin.list({ page: 1, limit: 2, skip: 0 });
    expect(first.meta.total).toBe(3);
    expect(first.data.map((user) => user.email)).toEqual(['u1@example.com', 'u2@example.com']);
    const second = await userAdmin.list({ page: 2, limit: 2, skip: 2 });
    expect(second.data.map((user) => user.email)).toEqual(['u3@example.com']);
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
    const { data } = await userAdmin.list({ page: 1, limit: 10, skip: 0 });
    expect(data.map((user) => user.id)).toEqual(ids.map((id) => id.toHexString()));
  });

  it('setRole saves the role and returns the user; unknown ids are a NotFoundError', async () => {
    const id = await insert();
    const updated = await userAdmin.setRole(id, 'admin');
    expect(updated.role).toBe('admin');
    expect((await findAuthUser(id))?.role).toBe('admin');
    await expect(
      userAdmin.setRole(new mongoose.Types.ObjectId().toHexString(), 'admin'),
    ).rejects.toMatchObject({ status: 404 });
    await expect(userAdmin.setRole('nope', 'admin')).rejects.toMatchObject({ status: 404 });
  });

  it('setRole rejects a role outside the enum and keeps the stored one', async () => {
    const id = await insert();
    await expect(userAdmin.setRole(id, 'root' as Role)).rejects.toThrow(/role/);
    expect((await findAuthUser(id))?.role).toBe('user');
  });

  it('remove deletes only the user document and reports a missing one as NotFoundError', async () => {
    const id = await insert();
    await userAdmin.remove(id);
    expect(await UserModel.countDocuments()).toBe(0);
    await expect(userAdmin.remove(id)).rejects.toMatchObject({ status: 404 });
    await expect(userAdmin.remove('nope')).rejects.toMatchObject({ status: 404 });
  });

  it('exists is true only for a stored user', async () => {
    const id = await insert();
    expect(await userAdmin.exists(id)).toBe(true);
    expect(await userAdmin.exists(new mongoose.Types.ObjectId().toHexString())).toBe(false);
    expect(await userAdmin.exists('nope')).toBe(false);
  });
});

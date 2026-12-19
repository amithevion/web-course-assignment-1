import mongoose from 'mongoose';
import type { Role } from '../../contracts/dto';
import User from '../../models/user_model';
import { UserController } from '../../controllers/user_controller';
import { findAuthUser, userAdmin } from '../../services/user_service';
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

const input = {
  name: 'Dana Levi',
  email: 'dana@example.com',
  password: '$2b$04$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234',
  role: 'user' as const,
};

/** Inserts a user through the model and returns its id as a string. */
async function insert(
  overrides: Partial<Omit<typeof input, 'role'>> & { role?: Role } = {},
): Promise<string> {
  const doc = await User.create({ ...input, ...overrides });
  return doc.id as string;
}

describe('user model and user service queries', () => {
  test('creates a user and keeps the hash', async () => {
    const doc = await User.create(input);
    expect(doc).toMatchObject({ name: 'Dana Levi', email: 'dana@example.com', role: 'user' });
    expect(doc.id).toMatch(/^[0-9a-f]{24}$/);
    expect(doc.createdAt).toBeInstanceOf(Date);
    expect(doc.password).toBe(input.password);
  });

  test('stores the email lowercased and trimmed', async () => {
    await insert({ email: '  Dana@Example.COM ' });
    const stored = await mongoose.connection.collection('users').findOne({});
    expect(stored?.email).toBe('dana@example.com');
  });

  test('refuses a duplicate email, whatever the letter case, with the duplicate key code', async () => {
    await insert();
    await expect(insert({ email: 'DANA@example.com' })).rejects.toMatchObject({ code: 11000 });
    expect(await User.countDocuments()).toBe(1);
  });

  test('selects the hash only when asked for it', async () => {
    await insert();
    const found = await User.findOne({ email: 'dana@example.com' }).select('+password').lean();
    expect(found?.password).toBe(input.password);
    expect(await User.findOne({ email: 'nobody@example.com' }).lean()).toBeNull();
  });

  test('never selects password by default (AD-12)', async () => {
    await insert();
    const plain = await User.findOne({ email: 'dana@example.com' }).lean();
    expect(plain).not.toHaveProperty('password');
  });

  test('findAuthUser returns id and role, or null for an unknown or malformed id', async () => {
    const id = await insert({ role: 'admin' });
    expect(await findAuthUser(id)).toEqual({ _id: id, role: 'admin' });
    expect(await findAuthUser(new mongoose.Types.ObjectId().toHexString())).toBeNull();
    expect(await findAuthUser('nope')).toBeNull();
  });

  test('rejects a role outside user and admin', async () => {
    await expect(insert({ role: 'root' as never })).rejects.toThrow();
  });

  test('rejects an empty or over-long name', async () => {
    await expect(insert({ name: '' })).rejects.toThrow();
    await expect(insert({ name: 'x'.repeat(61) })).rejects.toThrow();
  });

  test('toJSON never sends the hash or the refresh tokens, even when they were selected (INV-8)', async () => {
    await insert();
    const doc = await User.findOne().select('+password +refresh_tokens');
    expect(doc?.password).toBe(input.password);
    const json = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>;
    expect(json).not.toHaveProperty('password');
    expect(json).not.toHaveProperty('refresh_tokens');
    expect(json).toMatchObject({ email: 'dana@example.com', __v: 0 });
  });

  test('list returns every user oldest first', async () => {
    // Inserted newest first, so only the sort puts them in order.
    const created = new Date('2026-01-01T00:00:00.000Z');
    for (const n of [3, 1, 2]) {
      await User.collection.insertOne({
        ...input,
        email: `u${n}@example.com`,
        createdAt: new Date(created.getTime() + n * 1000),
        updatedAt: created,
      });
    }
    const users = await userAdmin.list();
    expect(users.map((user) => user.email)).toEqual([
      'u1@example.com',
      'u2@example.com',
      'u3@example.com',
    ]);
  });

  test('list breaks createdAt ties by id so pages are stable', async () => {
    const at = new Date('2026-01-01T00:00:00.000Z');
    const ids = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
    for (const _id of [...ids].reverse()) {
      await User.collection.insertOne({
        _id,
        ...input,
        email: `${_id.toHexString()}@example.com`,
        createdAt: at,
        updatedAt: at,
      });
    }
    const users = await userAdmin.list();
    expect(users.map((user) => String(user._id))).toEqual(ids.map((id) => id.toHexString()));
  });

  test('setRole saves the role and returns the user; unknown ids give null', async () => {
    const id = await insert();
    const updated = await userAdmin.setRole(id, 'admin');
    expect(updated?.role).toBe('admin');
    expect((await findAuthUser(id))?.role).toBe('admin');
    expect(
      await userAdmin.setRole(new mongoose.Types.ObjectId().toHexString(), 'admin'),
    ).toBeNull();
    expect(await userAdmin.setRole('nope', 'admin')).toBeNull();
  });

  test('setRole rejects a role outside the enum and keeps the stored one', async () => {
    const id = await insert();
    await expect(userAdmin.setRole(id, 'root' as Role)).rejects.toThrow(/role/);
    expect((await findAuthUser(id))?.role).toBe('user');
  });

  test('remove deletes only the user document and reports a missing one as false', async () => {
    const id = await insert();
    expect(await userAdmin.remove(id)).toBe(true);
    expect(await User.countDocuments()).toBe(0);
    expect(await userAdmin.remove(id)).toBe(false);
    expect(await userAdmin.remove('nope')).toBe(false);
  });

  test('exists is true only for a stored user', async () => {
    const id = await insert();
    expect(await userAdmin.exists(id)).toBe(true);
    expect(await userAdmin.exists(new mongoose.Types.ObjectId().toHexString())).toBe(false);
    expect(await userAdmin.exists('nope')).toBe(false);
  });

  test('the inherited list of the user controller sends the user documents oldest first, with no hash or tokens', async () => {
    const at = new Date('2026-01-01T00:00:00.000Z');
    for (const n of [2, 1]) {
      await User.collection.insertOne({
        ...input,
        email: `u${n}@example.com`,
        createdAt: new Date(at.getTime() + n * 1000),
        updatedAt: at,
        __v: 0,
      });
    }
    const sent: { status: number; body: unknown } = { status: 0, body: undefined };
    const res = {
      status(code: number) {
        sent.status = code;
        return res;
      },
      json(body: unknown) {
        sent.body = body;
        return res;
      },
    };
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const controller = new UserController();
    await controller.getAll({ query: {} } as never, res as never);
    log.mockRestore();
    const users = JSON.parse(JSON.stringify(sent.body)) as { email: string }[];
    expect(sent.status).toBe(200);
    expect(users.map((user) => user.email)).toEqual(['u1@example.com', 'u2@example.com']);
    expect(JSON.stringify(users)).not.toMatch(/password|refresh_tokens/);
  });
});

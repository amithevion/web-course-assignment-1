import mongoose from 'mongoose';
import User from '../../models/user_model';
import {
  addRefreshToken,
  MAX_REFRESH_TOKENS,
  retryOnVersionError,
} from '../../services/user_service';
import appPromise from '../../app';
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

async function storedTokens(userId: string): Promise<string[]> {
  const doc = await mongoose.connection
    .collection('users')
    .findOne({ _id: new mongoose.Types.ObjectId(userId) });
  return (doc?.refresh_tokens as string[] | undefined) ?? [];
}

const load = (id: string) => User.findById(id).select('+refresh_tokens');

async function change(id: string, edit: (tokens: string[]) => string[]) {
  const user = await load(id);
  user!.refresh_tokens = edit(user!.refresh_tokens);
  await user!.save({ timestamps: false });
}

describe('refresh token store (E01-REQ-34)', () => {
  test('keeps one entry per stored token, in order', async () => {
    const { user } = await addUser();
    await change(user._id, (tokens) => [...tokens, 'a']);
    await change(user._id, (tokens) => [...tokens, 'b']);
    expect(await storedTokens(user._id)).toEqual(['a', 'b']);
  });

  test('a save does not change updatedAt when it is made with timestamps off', async () => {
    const { user } = await addUser({ createdAt: new Date('2026-01-01T00:00:00Z') });
    await change(user._id, (tokens) => [...tokens, 'a']);
    const stored = await User.findById(user._id).lean();
    expect(stored?.updatedAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  test("one user's tokens are never another user's", async () => {
    const { user } = await addUser();
    const { user: other } = await addUser();
    await change(user._id, () => ['a']);
    await change(other._id, () => ['b']);
    expect(await storedTokens(user._id)).toEqual(['a']);
    expect(await storedTokens(other._id)).toEqual(['b']);
  });

  test('a token that starts with a dollar sign is stored as text, not read as a field path', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['$refresh_tokens']);
    expect(await storedTokens(user._id)).toEqual(['$refresh_tokens']);
  });
});

describe('optimistic concurrency (E01-REQ-149)', () => {
  test('the second of two saves of one loaded user fails with a VersionError and changes nothing', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['a']);
    const first = await load(user._id);
    const second = await load(user._id);
    first!.refresh_tokens = ['a', 'first'];
    await first!.save({ timestamps: false });
    second!.refresh_tokens = ['a', 'second'];
    await expect(second!.save({ timestamps: false })).rejects.toBeInstanceOf(
      mongoose.Error.VersionError,
    );
    expect(await storedTokens(user._id)).toEqual(['a', 'first']);
  });

  test('every save raises __v by one', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['a']);
    await change(user._id, () => ['a', 'b']);
    expect((await User.findById(user._id).lean())?.__v).toBe(2);
  });

  test('retryOnVersionError runs the change again on a fresh document, so the second request sees the first', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['a']);
    let attempts = 0;
    const consume = (token: string) =>
      retryOnVersionError(async () => {
        attempts += 1;
        const doc = await load(user._id);
        if (attempts === 1) await new Promise((resolve) => setTimeout(resolve, 50));
        const found = doc!.refresh_tokens.includes(token);
        if (found) doc!.refresh_tokens.splice(doc!.refresh_tokens.indexOf(token), 1);
        await doc!.save({ timestamps: false });
        return found;
      });
    const results = await Promise.all([consume('a'), consume('a')]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(attempts).toBeGreaterThan(2);
    expect(await storedTokens(user._id)).toEqual([]);
  });

  test('exactly one of ten concurrent consumers of one token wins', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['a', 'keep']);
    const consume = () =>
      retryOnVersionError(async () => {
        const doc = await load(user._id);
        if (!doc!.refresh_tokens.includes('a')) return false;
        doc!.refresh_tokens.splice(doc!.refresh_tokens.indexOf('a'), 1);
        await doc!.save({ timestamps: false });
        return true;
      });
    const results = await Promise.all(Array.from({ length: 10 }, consume));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await storedTokens(user._id)).toEqual(['keep']);
  });

  test('retryOnVersionError passes any other error through at once, and gives up after ten attempts', async () => {
    let calls = 0;
    await expect(
      retryOnVersionError(async () => {
        calls += 1;
        throw new Error('database down');
      }),
    ).rejects.toThrow('database down');
    expect(calls).toBe(1);
    calls = 0;
    const error = new mongoose.Error.VersionError(new User(), 0, ['refresh_tokens']);
    await expect(
      retryOnVersionError(async () => {
        calls += 1;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(calls).toBe(10);
  });

  test('retryOnVersionError returns what the change returns', async () => {
    await expect(retryOnVersionError(async () => 42)).resolves.toBe(42);
  });
});

describe('addRefreshToken keeps the stored array bounded (E01-REQ-136)', () => {
  test('adds the newest last', () => {
    expect(addRefreshToken(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
  });

  test('keeps at most MAX_REFRESH_TOKENS (10), dropping the oldest first', () => {
    expect(MAX_REFRESH_TOKENS).toBe(10);
    const hashes = Array.from({ length: 10 }, (_, i) => `h${i}`);
    expect(addRefreshToken(hashes, 'new')).toEqual([...hashes.slice(1), 'new']);
  });
});

describe('stored refresh tokens never leave (INV-8)', () => {
  test('the field is not selected by default, and only when asked for', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['secret-token']);
    const plain = await User.findById(user._id);
    expect(plain?.refresh_tokens).toBeUndefined();
    expect(JSON.stringify(plain)).not.toContain('secret-token');
    const asked = await User.findById(user._id).select('+refresh_tokens');
    expect(asked?.refresh_tokens).toEqual(['secret-token']);
  });

  test('toJSON drops the array and the hash even from a document that selected them', async () => {
    const { user } = await addUser();
    await change(user._id, () => ['secret-token']);
    const full = await User.findById(user._id).select('+refresh_tokens +password');
    expect(full?.refresh_tokens).toEqual(['secret-token']);
    const text = JSON.stringify(full);
    expect(text).not.toMatch(/secret-token|refresh_tokens|password/);
    expect(JSON.parse(text)).toMatchObject({ _id: user._id, __v: 1 });
  });
});

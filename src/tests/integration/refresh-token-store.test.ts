import express, { Router } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { config } from '../../config/env';
import { BaseController } from '../../controllers/base_controller';
import { UsersController } from '../../controllers/users_controller';
import { UserModel } from '../../models/user_model';
import { errorHandler } from '../../middleware/error_handler';
import {
  EXPIRED_TOKEN_GRACE_SECONDS,
  MAX_REFRESH_TOKENS,
  clearRefreshTokens,
  consumeRefreshToken,
  rotateRefreshToken,
  storeRefreshToken,
  toUserDto,
} from '../../services/user_service';
import { createUser, setupTestDb, storedRefreshTokens } from '../helpers';

// E01-REQ-34 and INV-8: the user stores each valid refresh token in an array that no response
// shows. The three service functions are the whole write side.

setupTestDb();

describe('refresh token store (E01-REQ-34)', () => {
  it('keeps one entry per stored token, in order', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'a');
    await storeRefreshToken(user.id, 'b');
    expect(await storedRefreshTokens(user.id)).toEqual(['a', 'b']);
  });

  it('consumeRefreshToken removes the token once and says so only once', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'a');
    await storeRefreshToken(user.id, 'b');
    expect(await consumeRefreshToken(user.id, 'a')).toBe(true);
    expect(await consumeRefreshToken(user.id, 'a')).toBe(false);
    expect(await storedRefreshTokens(user.id)).toEqual(['b']);
  });

  it('consumeRefreshToken never takes a token of another user', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await storeRefreshToken(user.id, 'a');
    expect(await consumeRefreshToken(other.id, 'a')).toBe(false);
    expect(await storedRefreshTokens(user.id)).toEqual(['a']);
  });

  it('concurrent consumeRefreshToken calls: exactly one wins', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'a');
    const results = await Promise.all(
      Array.from({ length: 10 }, () => consumeRefreshToken(user.id, 'a')),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('rotateRefreshToken removes the old token and appends the new one at the end, and returns the role', async () => {
    const { user } = await createUser({ role: 'admin' });
    await storeRefreshToken(user.id, 'a');
    await storeRefreshToken(user.id, 'b');
    await storeRefreshToken(user.id, 'c');
    expect(await rotateRefreshToken(user.id, 'b', 'b2')).toEqual({ role: 'admin' });
    expect(await storedRefreshTokens(user.id)).toEqual(['a', 'c', 'b2']);
  });

  it('rotateRefreshToken returns null and changes nothing for a token that is not stored', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await storeRefreshToken(user.id, 'a');
    await storeRefreshToken(other.id, 'x');
    expect(await rotateRefreshToken(user.id, 'zzz', 'n')).toBeNull();
    expect(await rotateRefreshToken(other.id, 'a', 'n')).toBeNull();
    expect(await rotateRefreshToken('nope', 'a', 'n')).toBeNull();
    expect(await rotateRefreshToken('665f1c2e8a3b4c5d6e7f8091', 'a', 'n')).toBeNull();
    expect(await storedRefreshTokens(user.id)).toEqual(['a']);
    expect(await storedRefreshTokens(other.id)).toEqual(['x']);
  });

  it('concurrent rotateRefreshToken calls with one token: exactly one wins and one new token is stored', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'a');
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => rotateRefreshToken(user.id, 'a', `next-${i}`)),
    );
    expect(results.filter((result) => result !== null)).toHaveLength(1);
    const stored = await storedRefreshTokens(user.id);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatch(/^next-\d$/);
  });

  it('rotateRefreshToken does not change updatedAt', async () => {
    const { user } = await createUser({ createdAt: new Date('2026-01-01T00:00:00Z') });
    await storeRefreshToken(user.id, 'a');
    await rotateRefreshToken(user.id, 'a', 'b');
    const stored = await UserModel.findById(user.id).lean();
    expect(stored?.updatedAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('clearRefreshTokens empties only that user', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await storeRefreshToken(user.id, 'a');
    await storeRefreshToken(other.id, 'b');
    await clearRefreshTokens(user.id);
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    expect(await storedRefreshTokens(other.id)).toEqual(['b']);
  });

  it('ignores a malformed or unknown user id', async () => {
    await expect(storeRefreshToken('nope', 'a')).resolves.toBeUndefined();
    await expect(clearRefreshTokens('nope')).resolves.toBeUndefined();
    expect(await consumeRefreshToken('nope', 'a')).toBe(false);
    expect(await consumeRefreshToken('665f1c2e8a3b4c5d6e7f8091', 'a')).toBe(false);
  });

  it('does not change updatedAt when tokens change', async () => {
    const { user } = await createUser({ createdAt: new Date('2026-01-01T00:00:00Z') });
    await storeRefreshToken(user.id, 'a');
    await consumeRefreshToken(user.id, 'a');
    const stored = await UserModel.findById(user.id).lean();
    expect(stored?.updatedAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('the stored array stays bounded', () => {
  // Past the grace period, so these tokens count as expired for the cleanup.
  const EXPIRED_AGO = EXPIRED_TOKEN_GRACE_SECONDS + 60;
  const signed = (userId: string, expiresIn: number, jwtid: string) =>
    jwt.sign({ sub: userId }, config.REFRESH_TOKEN_SECRET, { expiresIn, jwtid });

  it('keeps at most MAX_REFRESH_TOKENS (10), dropping the oldest first', async () => {
    expect(MAX_REFRESH_TOKENS).toBe(10);
    const { user } = await createUser();
    const tokens = Array.from({ length: 13 }, (_, i) => `t${i}`);
    for (const token of tokens) await storeRefreshToken(user.id, token);
    expect(await storedRefreshTokens(user.id)).toEqual(tokens.slice(3));
  });

  it('keeps a token that expired only a moment ago (grace period), so a concurrent cleanup cannot take one that was just verified', async () => {
    const { user } = await createUser();
    const justExpired = signed(user.id, -5, 'just');
    await storeRefreshToken(user.id, justExpired);
    await storeRefreshToken(user.id, 'a');
    expect(await storedRefreshTokens(user.id)).toEqual([justExpired, 'a']);
    expect(await rotateRefreshToken(user.id, 'a', 'a2')).toEqual({ role: 'user' });
    expect(await storedRefreshTokens(user.id)).toEqual([justExpired, 'a2']);
  });

  it('drops expired tokens when a new one is stored, and keeps live and unreadable ones', async () => {
    const { user } = await createUser();
    const expired = signed(user.id, -EXPIRED_AGO, 'old');
    const live = signed(user.id, 3600, 'live');
    await storeRefreshToken(user.id, expired);
    await storeRefreshToken(user.id, 'not-a-jwt');
    await storeRefreshToken(user.id, live);
    expect(await storedRefreshTokens(user.id)).toEqual(['not-a-jwt', live]);
  });

  it('expired tokens do not use up the cap', async () => {
    const { user } = await createUser();
    const kept = Array.from({ length: 9 }, (_, i) => signed(user.id, 3600, `live${i}`));
    for (const token of kept) await storeRefreshToken(user.id, token);
    await UserModel.updateOne(
      { _id: user.id },
      { $push: { refreshTokens: signed(user.id, -EXPIRED_AGO, 'stale') } },
    );
    const fresh = signed(user.id, 3600, 'fresh');
    await storeRefreshToken(user.id, fresh);
    expect(await storedRefreshTokens(user.id)).toEqual([...kept, fresh]);
  });

  it('rotateRefreshToken drops the expired tokens of that user as well', async () => {
    const { user } = await createUser();
    const expired = signed(user.id, -EXPIRED_AGO, 'old');
    await UserModel.updateOne({ _id: user.id }, { $push: { refreshTokens: expired } });
    await storeRefreshToken(user.id, 'a');
    await UserModel.updateOne({ _id: user.id }, { $push: { refreshTokens: 'b' } });
    expect(await rotateRefreshToken(user.id, 'a', 'a2')).toEqual({ role: 'user' });
    expect(await storedRefreshTokens(user.id)).toEqual(['b', 'a2']);
  });
});

describe('rotation keeps the newest tokens at the end', () => {
  it('a rotated token is the last element, and every other token keeps its order', async () => {
    const { user } = await createUser();
    for (const token of ['a', 'b', 'c', 'd']) await storeRefreshToken(user.id, token);
    await rotateRefreshToken(user.id, 'a', 'a2');
    expect(await storedRefreshTokens(user.id)).toEqual(['b', 'c', 'd', 'a2']);
    await rotateRefreshToken(user.id, 'd', 'd2');
    expect(await storedRefreshTokens(user.id)).toEqual(['b', 'c', 'a2', 'd2']);
    // The newest token being rotated stays last and nothing is duplicated.
    await rotateRefreshToken(user.id, 'd2', 'd3');
    expect(await storedRefreshTokens(user.id)).toEqual(['b', 'c', 'a2', 'd3']);
  });

  it('a device that logged in first but refreshed recently survives an eleventh login; the least recently issued token is dropped', async () => {
    const { user } = await createUser();
    const tokens = Array.from({ length: 10 }, (_, i) => `t${i}`);
    for (const token of tokens) await storeRefreshToken(user.id, token);
    // The first device refreshes, so t0 becomes t0b at the end; t1 is now the oldest issued.
    await rotateRefreshToken(user.id, 't0', 't0b');
    await storeRefreshToken(user.id, 'eleventh');
    const stored = await storedRefreshTokens(user.id);
    expect(stored).toEqual([...tokens.slice(2), 't0b', 'eleventh']);
    expect(stored).toContain('t0b');
    expect(stored).not.toContain('t1');
    expect(await rotateRefreshToken(user.id, 't1', 'x')).toBeNull();
  });

  it('rotation keeps at most MAX_REFRESH_TOKENS', async () => {
    const { user } = await createUser();
    const tokens = Array.from({ length: 10 }, (_, i) => `t${i}`);
    for (const token of tokens) await storeRefreshToken(user.id, token);
    await UserModel.updateOne(
      { _id: user.id },
      { $push: { refreshTokens: { $each: ['extra1', 'extra2'] } } },
    );
    expect(await rotateRefreshToken(user.id, 't5', 't5b')).toEqual({ role: 'user' });
    const stored = await storedRefreshTokens(user.id);
    expect(stored).toHaveLength(MAX_REFRESH_TOKENS);
    expect(stored[stored.length - 1]).toBe('t5b');
  });

  it('a token that starts with a dollar sign is stored as text, not read as a field path', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, '$refreshTokens');
    expect(await rotateRefreshToken(user.id, '$refreshTokens', '$role')).toEqual({ role: 'user' });
    expect(await storedRefreshTokens(user.id)).toEqual(['$role']);
  });

  it('a failing cleanup is logged and does not fail the rotation', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'a');
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const find = jest.spyOn(UserModel, 'findById').mockImplementation(() => {
      throw new Error('cleanup down');
    });
    try {
      await expect(rotateRefreshToken(user.id, 'a', 'a2')).resolves.toEqual({ role: 'user' });
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      find.mockRestore();
      log.mockRestore();
    }
    expect(await storedRefreshTokens(user.id)).toEqual(['a2']);
  });
});

describe('stored refresh tokens never leave (INV-8)', () => {
  it('the field is not selected by default, and only when asked for', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'secret-token');
    const plain = await UserModel.findById(user.id);
    expect(plain?.refreshTokens).toBeUndefined();
    expect(JSON.stringify(plain)).not.toContain('secret-token');
    const asked = await UserModel.findById(user.id).select('+refreshTokens');
    expect(asked?.refreshTokens).toEqual(['secret-token']);
  });

  it('toUserDto copies named fields, so a document that holds the array still maps clean', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'secret-token');
    const full = await UserModel.findById(user.id).select('+refreshTokens +passwordHash');
    const dto = toUserDto(full!);
    expect(Object.keys(dto)).toEqual(['id', 'name', 'email', 'role', 'createdAt']);
    expect(JSON.stringify(dto)).not.toMatch(/secret-token|passwordHash/);
  });

  it('the inherited BaseController handlers of the users controller answer UserDtos only', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'secret-token');
    const controller = new UsersController();
    const router = Router();
    router.get('/', controller.getAll.bind(controller));
    router.get('/:id', controller.getById.bind(controller));
    const app = express().use('/users', router).use(errorHandler);
    const list = await request(app).get('/users');
    const one = await request(app).get(`/users/${user.id}`);
    expect(list.status).toBe(200);
    expect(one.status).toBe(200);
    for (const text of [JSON.stringify(list.body), JSON.stringify(one.body)]) {
      expect(text).not.toMatch(/secret-token|refreshTokens|passwordHash/);
    }
  });

  it('a plain BaseController on the users model leaks nothing either (the field is select: false)', async () => {
    const { user } = await createUser();
    await storeRefreshToken(user.id, 'secret-token');
    const controller = new BaseController(UserModel, 'User not found.');
    const app = express().get('/users/:id', controller.getById.bind(controller)).use(errorHandler);
    const res = await request(app).get(`/users/${user.id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/secret-token|refreshTokens|passwordHash/);
  });
});

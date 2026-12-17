import express, { Router } from 'express';
import request from 'supertest';
import { BaseController } from '../../controllers/base_controller';
import { UsersController } from '../../controllers/users_controller';
import { UserModel } from '../../models/user_model';
import { errorHandler } from '../../middleware/error_handler';
import {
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

  it('rotateRefreshToken swaps the token in place with one write and returns the role', async () => {
    const { user } = await createUser({ role: 'admin' });
    await storeRefreshToken(user.id, 'a');
    await storeRefreshToken(user.id, 'b');
    await storeRefreshToken(user.id, 'c');
    expect(await rotateRefreshToken(user.id, 'b', 'b2')).toEqual({ role: 'admin' });
    expect(await storedRefreshTokens(user.id)).toEqual(['a', 'b2', 'c']);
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

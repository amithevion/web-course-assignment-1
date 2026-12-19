import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import auth from '../../controllers/auth_controller';
import User from '../../models/user_model';
import * as tokenService from '../../services/token_service';
import * as userService from '../../services/user_service';

const dana = {
  _id: '665f1c2e8a3b4c5d6e7f8091',
  name: 'Dana',
  email: 'dana@example.com',
  role: 'user' as const,
};

// The controller talks to the user service, the token helpers and the `User` model; they are
// replaced here, so these tests need no database. They follow the slide steps (02 A s39, s41, s43):
// findById, includes, indexOf (in-place replacement on refresh, splice on logout), save.
let createUser: jest.SpiedFunction<typeof userService.createUser>;
let verifyCredentials: jest.SpiedFunction<typeof userService.verifyCredentials>;
let signAccess: jest.SpiedFunction<typeof tokenService.signAccessToken>;
let signRefresh: jest.SpiedFunction<typeof tokenService.signRefreshToken>;
let issued = 0;

/** A stand-in for the user document that `User.findById(...).select(...)` resolves with. */
function fakeUser(stored: string[]) {
  return {
    refresh_tokens: [...stored],
    save: jest.fn().mockResolvedValue(undefined),
  };
}
let found: ReturnType<typeof fakeUser> | null;
let findById: jest.SpiedFunction<typeof User.findById>;

beforeEach(() => {
  issued = 0;
  found = null;
  createUser = jest.spyOn(userService, 'createUser').mockResolvedValue({ user: dana as never });
  verifyCredentials = jest
    .spyOn(userService, 'verifyCredentials')
    .mockImplementation(async (email, password) =>
      email === dana.email && password === 'Secret123' ? { _id: dana._id, role: 'user' } : null,
    );
  signAccess = jest
    .spyOn(tokenService, 'signAccessToken')
    .mockImplementation((id) => `access-for-${id}`);
  signRefresh = jest
    .spyOn(tokenService, 'signRefreshToken')
    .mockImplementation((id) => `refresh-${(issued += 1)}-for-${id}`);
  jest
    .spyOn(tokenService, 'verifyRefreshToken')
    .mockImplementation((token) => ({ _id: token.split('-for-')[1] ?? 'bad' }));
  findById = jest.spyOn(User, 'findById').mockImplementation((() => ({
    select: async () => found,
  })) as never);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

/** Runs a handler with a fake request and response; what it sent comes back. */
async function call(
  handler: (req: Request, res: Response) => unknown,
  body: unknown,
  authorization?: string,
) {
  const sent = { status: 0, body: undefined as unknown, sendCalls: 0 };
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    send(payload?: unknown) {
      sent.sendCalls += 1;
      sent.body = payload;
      return res;
    },
    sendStatus(code: number) {
      sent.status = code;
      return res;
    },
  };
  await handler(
    { body, headers: authorization ? { authorization } : {} } as unknown as Request,
    res as unknown as Response,
  );
  return sent;
}

describe('auth controller', () => {
  test('register always creates the role user and sends the saved user with no tokens (200)', async () => {
    const result = await call(auth.register, {
      name: 'Dana',
      email: dana.email,
      password: 'Secret123',
      // a caller cannot smuggle a role in
      role: 'admin',
    });
    expect(createUser).toHaveBeenCalledWith({
      name: 'Dana',
      email: dana.email,
      password: 'Secret123',
      role: 'user',
    });
    expect(result).toMatchObject({ status: 200, body: dana });
    expect(signAccess).not.toHaveBeenCalled();
    expect(signRefresh).not.toHaveBeenCalled();
  });

  test('register answers a taken email with 400 and the text from the service', async () => {
    createUser.mockResolvedValueOnce({ error: 'user already registered' });
    const result = await call(auth.register, {
      name: 'D',
      email: dana.email,
      password: 'Secret123',
    });
    expect(result).toMatchObject({
      status: 400,
      body: { status: 'fail', message: 'user already registered' },
    });
  });

  test('register answers 400 with the error text when the service throws', async () => {
    createUser.mockRejectedValueOnce(new Error('database down'));
    const result = await call(auth.register, { name: 'D', email: dana.email, password: 'x' });
    expect(result).toMatchObject({
      status: 400,
      body: { status: 'fail', message: 'database down' },
    });
  });

  test('login sends only the pair and stores the refresh token with save()', async () => {
    found = fakeUser(['older']);
    const result = await call(auth.login, { email: dana.email, password: 'Secret123' });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      accessToken: `access-for-${dana._id}`,
      refreshToken: `refresh-1-for-${dana._id}`,
    });
    expect(found.refresh_tokens).toEqual(['older', `refresh-1-for-${dana._id}`]);
    expect(found.save).toHaveBeenCalledTimes(1);
  });

  test('login gives one shared message for an unknown email and a wrong password', async () => {
    const unknown = await call(auth.login, { email: 'nobody@example.com', password: 'Secret123' });
    const wrong = await call(auth.login, { email: dana.email, password: 'Wrong1234' });
    expect(unknown.status).toBe(400);
    expect(unknown.body).toEqual({ status: 'fail', message: 'bad email or password' });
    expect(wrong).toEqual(unknown);
    expect(findById).not.toHaveBeenCalled();
  });

  test('login answers a missing email or password with the same 400', async () => {
    for (const body of [{}, { email: dana.email }, { password: 'Secret123' }]) {
      const result = await call(auth.login, body);
      expect(result.status).toBe(400);
      expect(result.body).toEqual({ status: 'fail', message: 'bad email or password' });
    }
  });

  test('login refuses a password over 72 bytes with the shared 400 and never asks the user service', async () => {
    for (const password of ['x'.repeat(73), `Secret123${'y'.repeat(64)}`, 'é'.repeat(37)]) {
      const result = await call(auth.login, { email: dana.email, password });
      expect(result.status).toBe(400);
      expect(result.body).toEqual({ status: 'fail', message: 'bad email or password' });
    }
    expect(verifyCredentials).not.toHaveBeenCalled();
    expect(signAccess).not.toHaveBeenCalled();
  });

  test('login still checks a password of exactly 72 bytes', async () => {
    await call(auth.login, { email: dana.email, password: 'x'.repeat(72) });
    expect(verifyCredentials).toHaveBeenCalledTimes(1);
  });

  test('login runs the steps again after a version error and stores the token once', async () => {
    const first = fakeUser([]);
    first.save.mockRejectedValueOnce(
      new mongoose.Error.VersionError(new User(), 0, ['refresh_tokens']),
    );
    const second = fakeUser([]);
    const users = [first, second];
    findById.mockImplementation((() => ({ select: async () => users.shift() ?? null })) as never);
    const result = await call(auth.login, { email: dana.email, password: 'Secret123' });
    expect(result.status).toBe(200);
    expect(second.refresh_tokens).toHaveLength(1);
    expect(second.save).toHaveBeenCalledTimes(1);
  });
});

describe('auth controller: refresh (02 A s41, s60)', () => {
  const token = `refresh-0-for-${dana._id}`;
  const header = `JWT ${token}`;

  test("puts the new token at the old token's own index (s41), saves, and sends the new pair", async () => {
    found = fakeUser(['a', token, 'b']);
    const result = await call(auth.refresh, {}, header);
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      accessToken: `access-for-${dana._id}`,
      refreshToken: `refresh-1-for-${dana._id}`,
    });
    expect(found.refresh_tokens).toEqual(['a', `refresh-1-for-${dana._id}`, 'b']);
    expect(found.save).toHaveBeenCalledTimes(1);
  });

  test('treats a token that is not stored as reuse: clears the array, saves and answers 400', async () => {
    found = fakeUser(['someone-else']);
    const result = await call(auth.refresh, {}, header);
    expect(result.status).toBe(400);
    expect(result.body).toEqual({ status: 'fail', message: 'invalid request' });
    expect(found.refresh_tokens).toEqual([]);
    expect(found.save).toHaveBeenCalledTimes(1);
    expect(signAccess).not.toHaveBeenCalled();
  });

  test('answers 400 for a user that is gone', async () => {
    found = null;
    const result = await call(auth.refresh, {}, header);
    expect(result.status).toBe(400);
    expect(result.body).toEqual({ status: 'fail', message: 'invalid request' });
  });

  test('answers 400 "authentication missing" with no header and touches nothing', async () => {
    const result = await call(auth.refresh, {});
    expect(result.status).toBe(400);
    expect(result.body).toEqual({ status: 'fail', message: 'authentication missing' });
    expect(findById).not.toHaveBeenCalled();
  });

  test('stops at a bad signature without touching the stored tokens', async () => {
    jest.spyOn(tokenService, 'verifyRefreshToken').mockImplementation(() => {
      throw new Error('invalid signature');
    });
    const result = await call(auth.refresh, {}, 'JWT junk');
    expect(result.status).toBe(400);
    expect(findById).not.toHaveBeenCalled();
  });

  test('runs again on the fresh document after a version error: the token is gone, so it is reuse', async () => {
    const stale = fakeUser([token]);
    stale.save.mockRejectedValueOnce(
      new mongoose.Error.VersionError(new User(), 0, ['refresh_tokens']),
    );
    const fresh = fakeUser([`refresh-9-for-${dana._id}`]);
    const users = [stale, fresh];
    findById.mockImplementation((() => ({ select: async () => users.shift() ?? null })) as never);
    const result = await call(auth.refresh, {}, header);
    expect(result.status).toBe(400);
    expect(fresh.refresh_tokens).toEqual([]);
    expect(fresh.save).toHaveBeenCalledTimes(1);
  });
});

describe('auth controller: logout (02 A s43)', () => {
  const token = `refresh-0-for-${dana._id}`;
  const header = `JWT ${token}`;

  test('splices the token out at its position, saves and answers 200 with an empty body', async () => {
    found = fakeUser(['a', token, 'b']);
    const result = await call(auth.logout, {}, header);
    expect(result).toMatchObject({ status: 200, body: undefined });
    expect(found.refresh_tokens).toEqual(['a', 'b']);
    expect(found.save).toHaveBeenCalledTimes(1);
  });

  test('treats a token that is not stored as reuse: clears the array and answers 403', async () => {
    found = fakeUser(['a', 'b']);
    const result = await call(auth.logout, {}, header);
    expect(result.status).toBe(403);
    expect(result.body).toEqual({ status: 'fail', message: 'invalid request' });
    expect(found.refresh_tokens).toEqual([]);
  });

  test('answers 403 with no header, for a user that is gone and for a bad signature', async () => {
    expect((await call(auth.logout, {})).status).toBe(403);
    found = null;
    expect((await call(auth.logout, {}, header)).status).toBe(403);
    jest.spyOn(tokenService, 'verifyRefreshToken').mockImplementation(() => {
      throw new Error('jwt expired');
    });
    const result = await call(auth.logout, {}, header);
    expect(result.status).toBe(403);
    expect(result.body).toEqual({ status: 'fail', message: 'jwt expired' });
  });
});

describe('auth controller: handler names (E01-REQ-77)', () => {
  test.each([
    ['register', auth.register, { name: 'Dana', email: dana.email, password: 'Secret123' }],
    ['login', auth.login, { email: dana.email, password: 'Secret123' }],
    ['logout', auth.logout, {}],
    ['refresh', auth.refresh, {}],
  ] as const)('%s logs its name and nothing from the body', async (name, handler, body) => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await call(handler, body, `JWT refresh-0-for-${dana._id}`);
    expect(log).toHaveBeenCalledWith(name);
    expect(JSON.stringify(log.mock.calls)).not.toContain('Secret123');
  });
});

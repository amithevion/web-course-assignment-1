import type { Request, Response } from 'express';
import { ConflictError, UnauthorizedError } from '../../common/errors';
import auth from '../../controllers/auth_controller';
import type { UserDto } from '../../contracts/dto';
import * as tokenService from '../../services/token_service';
import * as userService from '../../services/user_service';

const dana: UserDto = {
  id: '665f1c2e8a3b4c5d6e7f8091',
  name: 'Dana',
  email: 'dana@example.com',
  role: 'user',
  createdAt: '2026-12-17T09:30:00.000Z',
};

// The controller talks to the user service and the token helpers; both are replaced here, so
// these tests need no database.
let createUser: jest.SpiedFunction<typeof userService.createUser>;
let verifyCredentials: jest.SpiedFunction<typeof userService.verifyCredentials>;
let storeRefreshToken: jest.SpiedFunction<typeof userService.storeRefreshToken>;
let consumeRefreshToken: jest.SpiedFunction<typeof userService.consumeRefreshToken>;
let rotateRefreshToken: jest.SpiedFunction<typeof userService.rotateRefreshToken>;
let clearRefreshTokens: jest.SpiedFunction<typeof userService.clearRefreshTokens>;
let signAccess: jest.SpiedFunction<typeof tokenService.signAccessToken>;
let signRefresh: jest.SpiedFunction<typeof tokenService.signRefreshToken>;
let issued = 0;

beforeEach(() => {
  issued = 0;
  createUser = jest.spyOn(userService, 'createUser').mockResolvedValue(dana);
  verifyCredentials = jest
    .spyOn(userService, 'verifyCredentials')
    .mockImplementation(async (email, password) =>
      email === dana.email && password === 'Secret123' ? dana : null,
    );
  storeRefreshToken = jest.spyOn(userService, 'storeRefreshToken').mockResolvedValue();
  consumeRefreshToken = jest.spyOn(userService, 'consumeRefreshToken').mockResolvedValue(true);
  clearRefreshTokens = jest.spyOn(userService, 'clearRefreshTokens').mockResolvedValue();
  rotateRefreshToken = jest
    .spyOn(userService, 'rotateRefreshToken')
    .mockResolvedValue({ role: 'user' });
  signAccess = jest
    .spyOn(tokenService, 'signAccessToken')
    .mockImplementation((user) => `access-for-${user.id}-${user.role}`);
  signRefresh = jest
    .spyOn(tokenService, 'signRefreshToken')
    .mockImplementation((id) => `refresh-${(issued += 1)}-for-${id}`);
  jest
    .spyOn(tokenService, 'verifyRefreshToken')
    .mockImplementation((token) => ({ sub: token.split('-for-')[1] ?? 'bad' }));
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const expiresIn = '15m';

/** Runs a handler with a fake request and response; what it sent comes back. */
async function call(handler: (req: Request, res: Response) => unknown, body: unknown) {
  const sent = { status: 0, body: undefined as unknown, ended: false };
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(payload: unknown) {
      sent.body = payload;
      return res;
    },
    end() {
      sent.ended = true;
      return res;
    },
  };
  await handler({ body } as Request, res as unknown as Response);
  return sent;
}

describe('auth controller', () => {
  it('register always creates the role user and returns the user with no tokens', async () => {
    const result = await call(auth.register, {
      name: 'Dana',
      email: dana.email,
      password: 'Secret123',
      // a caller cannot smuggle a role in
      role: 'admin',
    });
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'user' }));
    expect(result).toMatchObject({ status: 201, body: dana });
    expect(signAccess).not.toHaveBeenCalled();
    expect(signRefresh).not.toHaveBeenCalled();
    expect(storeRefreshToken).not.toHaveBeenCalled();
  });

  it('register passes a duplicate email conflict through', async () => {
    createUser.mockRejectedValueOnce(new ConflictError('This email is already registered.'));
    await expect(
      call(auth.register, { name: 'D', email: dana.email, password: 'Secret123' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('login returns the user and a pair, and stores the refresh token', async () => {
    const result = await call(auth.login, { email: dana.email, password: 'Secret123' });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      user: dana,
      accessToken: `access-for-${dana.id}-user`,
      refreshToken: `refresh-1-for-${dana.id}`,
      expiresIn,
    });
    expect(storeRefreshToken).toHaveBeenCalledWith(dana.id, `refresh-1-for-${dana.id}`);
  });

  it('login gives one shared message for an unknown email and a wrong password', async () => {
    const unknown = await call(auth.login, {
      email: 'nobody@example.com',
      password: 'Secret123',
    }).catch((e: unknown) => e);
    const wrong = await call(auth.login, { email: dana.email, password: 'Wrong1234' }).catch(
      (e: unknown) => e,
    );
    expect(unknown).toBeInstanceOf(UnauthorizedError);
    expect(wrong).toBeInstanceOf(UnauthorizedError);
    expect((unknown as Error).message).toBe('Email or password is incorrect.');
    expect((wrong as Error).message).toBe((unknown as Error).message);
    expect(storeRefreshToken).not.toHaveBeenCalled();
  });

  it('login refuses a password over 72 bytes with the shared 401 and never asks the user service', async () => {
    for (const password of ['x'.repeat(73), `Secret123${'y'.repeat(64)}`, 'é'.repeat(37)]) {
      await expect(call(auth.login, { email: dana.email, password })).rejects.toBeInstanceOf(
        UnauthorizedError,
      );
    }
    expect(verifyCredentials).not.toHaveBeenCalled();
    expect(signAccess).not.toHaveBeenCalled();
  });

  it('login still checks a password of exactly 72 bytes', async () => {
    await expect(
      call(auth.login, { email: dana.email, password: 'x'.repeat(72) }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(verifyCredentials).toHaveBeenCalledTimes(1);
  });
});

describe('auth controller: refresh', () => {
  const token = `refresh-0-for-${dana.id}`;

  it('signs the next token first, swaps it in with one write, and returns the new pair', async () => {
    const result = await call(auth.refresh, { refreshToken: token });
    expect(rotateRefreshToken).toHaveBeenCalledWith(dana.id, token, `refresh-1-for-${dana.id}`);
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      accessToken: `access-for-${dana.id}-user`,
      refreshToken: `refresh-1-for-${dana.id}`,
      expiresIn,
    });
    expect(consumeRefreshToken).not.toHaveBeenCalled();
    expect(storeRefreshToken).not.toHaveBeenCalled();
    expect(clearRefreshTokens).not.toHaveBeenCalled();
  });

  it('puts the role that the write returned into the access token', async () => {
    rotateRefreshToken.mockResolvedValueOnce({ role: 'admin' });
    const result = await call(auth.refresh, { refreshToken: token });
    expect((result.body as { accessToken: string }).accessToken).toBe(
      `access-for-${dana.id}-admin`,
    );
  });

  it('treats a token that was not swapped as reuse: clears the user and answers 401', async () => {
    rotateRefreshToken.mockResolvedValueOnce(null);
    await expect(call(auth.refresh, { refreshToken: token })).rejects.toThrow(
      new UnauthorizedError('Your session has expired. Log in again.'),
    );
    expect(clearRefreshTokens).toHaveBeenCalledWith(dana.id);
    expect(storeRefreshToken).not.toHaveBeenCalled();
    expect(signAccess).not.toHaveBeenCalled();
  });

  it('stops at a bad signature without touching the stored tokens', async () => {
    jest.spyOn(tokenService, 'verifyRefreshToken').mockImplementation(() => {
      throw new UnauthorizedError('Log in to do this.');
    });
    await expect(call(auth.refresh, { refreshToken: 'junk' })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    expect(rotateRefreshToken).not.toHaveBeenCalled();
    expect(clearRefreshTokens).not.toHaveBeenCalled();
  });
});

describe('auth controller: logout', () => {
  it('consumes the posted token and clears nothing else', async () => {
    const result = await call(auth.logout, { refreshToken: `refresh-0-for-${dana.id}` });
    expect(result).toMatchObject({ status: 204, ended: true });
    expect(consumeRefreshToken).toHaveBeenCalledWith(dana.id, `refresh-0-for-${dana.id}`);
    expect(clearRefreshTokens).not.toHaveBeenCalled();
  });

  it('treats a token that was not stored as reuse: clears the user and answers 401', async () => {
    consumeRefreshToken.mockResolvedValueOnce(false);
    await expect(call(auth.logout, { refreshToken: `refresh-0-for-${dana.id}` })).rejects.toThrow(
      new UnauthorizedError('Your session has expired. Log in again.'),
    );
    expect(clearRefreshTokens).toHaveBeenCalledWith(dana.id);
  });
});

describe('auth controller: handler names (E01-REQ-77)', () => {
  it.each([
    ['register', auth.register, { name: 'Dana', email: dana.email, password: 'Secret123' }],
    ['login', auth.login, { email: dana.email, password: 'Secret123' }],
    ['logout', auth.logout, { refreshToken: `refresh-0-for-${dana.id}` }],
    ['refresh', auth.refresh, { refreshToken: `refresh-0-for-${dana.id}` }],
  ] as const)('%s logs its name and nothing from the body', async (name, handler, body) => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await call(handler, body);
    expect(log).toHaveBeenCalledWith(name);
    expect(JSON.stringify(log.mock.calls)).not.toContain('Secret123');
  });
});

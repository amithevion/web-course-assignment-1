import { ConflictError, UnauthorizedError } from '../../common/errors';
import { AuthController } from '../../controllers/auth_controller';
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
let signToken: jest.SpiedFunction<typeof tokenService.signAccessToken>;
let controller: AuthController;

beforeEach(() => {
  createUser = jest.spyOn(userService, 'createUser').mockResolvedValue(dana);
  verifyCredentials = jest
    .spyOn(userService, 'verifyCredentials')
    .mockImplementation(async (email, password) =>
      email === dana.email && password === 'Secret123' ? dana : null,
    );
  signToken = jest
    .spyOn(tokenService, 'signAccessToken')
    .mockImplementation((user) => `token-for-${user.id}-${user.role}`);
  controller = new AuthController();
});

afterEach(() => {
  jest.restoreAllMocks();
});

const expiresIn = '1d';

describe('auth controller', () => {
  it('register always creates the role user and returns an AuthResult', async () => {
    const result = await controller.registerUser({
      name: 'Dana',
      email: dana.email,
      password: 'Secret123',
      // a caller cannot smuggle a role in
      ...({ role: 'admin' } as object),
    });
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'user' }));
    expect(result).toEqual({ user: dana, token: `token-for-${dana.id}-user`, expiresIn });
  });

  it('register passes a duplicate email conflict through and issues no token', async () => {
    createUser.mockRejectedValueOnce(new ConflictError('This email is already registered.'));
    await expect(
      controller.registerUser({ name: 'D', email: dana.email, password: 'Secret123' }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(signToken).not.toHaveBeenCalled();
  });

  it('login returns an AuthResult for matching credentials', async () => {
    const result = await controller.loginUser({ email: dana.email, password: 'Secret123' });
    expect(result).toEqual({ user: dana, token: `token-for-${dana.id}-user`, expiresIn });
  });

  it('login gives one shared message for an unknown email and a wrong password', async () => {
    const unknown = await controller
      .loginUser({ email: 'nobody@example.com', password: 'Secret123' })
      .catch((e: unknown) => e);
    const wrong = await controller
      .loginUser({ email: dana.email, password: 'Wrong1234' })
      .catch((e: unknown) => e);
    expect(unknown).toBeInstanceOf(UnauthorizedError);
    expect(wrong).toBeInstanceOf(UnauthorizedError);
    expect((unknown as Error).message).toBe('Email or password is incorrect.');
    expect((wrong as Error).message).toBe((unknown as Error).message);
  });

  it('login refuses a password over 72 bytes with the shared 401 and never asks the user service', async () => {
    for (const password of ['x'.repeat(73), `Secret123${'y'.repeat(64)}`, 'é'.repeat(37)]) {
      await expect(controller.loginUser({ email: dana.email, password })).rejects.toBeInstanceOf(
        UnauthorizedError,
      );
    }
    expect(verifyCredentials).not.toHaveBeenCalled();
    expect(signToken).not.toHaveBeenCalled();
  });

  it('login still checks a password of exactly 72 bytes', async () => {
    await expect(
      controller.loginUser({ email: dana.email, password: 'x'.repeat(72) }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(verifyCredentials).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { ConflictError, UnauthorizedError } from '../../src/common/errors/index.js';
import type { UserDto } from '../../src/contracts/dto.js';
import { createAuthService } from '../../src/modules/auth/auth.service.js';

const dana: UserDto = {
  id: '665f1c2e8a3b4c5d6e7f8091',
  name: 'Dana',
  email: 'dana@example.com',
  role: 'user',
  createdAt: '2026-12-17T09:30:00.000Z',
};

function setup() {
  const users = {
    createUser: vi.fn(async (_input: { role: 'user' | 'admin' }) => dana),
    verifyCredentials: vi.fn(async (email: string, password: string) =>
      email === dana.email && password === 'Secret123' ? dana : null,
    ),
  };
  const signToken = vi.fn(
    (user: { id: string; role: string }) => `token-for-${user.id}-${user.role}`,
  );
  const service = createAuthService({ users, signToken, expiresIn: '1d' });
  return { users, signToken, service };
}

describe('auth service', () => {
  it('register always creates the role user and returns an AuthResult', async () => {
    const { users, service } = setup();
    const result = await service.register({
      name: 'Dana',
      email: dana.email,
      password: 'Secret123',
      // a caller cannot smuggle a role in
      ...({ role: 'admin' } as object),
    });
    expect(users.createUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'user' }));
    expect(result).toEqual({ user: dana, token: `token-for-${dana.id}-user`, expiresIn: '1d' });
  });

  it('register passes a duplicate email conflict through and issues no token', async () => {
    const { users, signToken, service } = setup();
    users.createUser.mockRejectedValueOnce(new ConflictError('This email is already registered.'));
    await expect(
      service.register({ name: 'D', email: dana.email, password: 'Secret123' }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(signToken).not.toHaveBeenCalled();
  });

  it('login returns an AuthResult for matching credentials', async () => {
    const { service } = setup();
    const result = await service.login({ email: dana.email, password: 'Secret123' });
    expect(result).toEqual({ user: dana, token: `token-for-${dana.id}-user`, expiresIn: '1d' });
  });

  it('login gives one shared message for an unknown email and a wrong password', async () => {
    const { service } = setup();
    const unknown = await service
      .login({ email: 'nobody@example.com', password: 'Secret123' })
      .catch((e: unknown) => e);
    const wrong = await service
      .login({ email: dana.email, password: 'Wrong1234' })
      .catch((e: unknown) => e);
    expect(unknown).toBeInstanceOf(UnauthorizedError);
    expect(wrong).toBeInstanceOf(UnauthorizedError);
    expect((unknown as Error).message).toBe('Email or password is incorrect.');
    expect((wrong as Error).message).toBe((unknown as Error).message);
  });

  it('login refuses a password over 72 bytes with the shared 401 and never asks the user service', async () => {
    const { users, signToken, service } = setup();
    for (const password of ['x'.repeat(73), `Secret123${'y'.repeat(64)}`, 'é'.repeat(37)]) {
      await expect(service.login({ email: dana.email, password })).rejects.toBeInstanceOf(
        UnauthorizedError,
      );
    }
    expect(users.verifyCredentials).not.toHaveBeenCalled();
    expect(signToken).not.toHaveBeenCalled();
  });

  it('login still checks a password of exactly 72 bytes', async () => {
    const { users, service } = setup();
    await expect(
      service.login({ email: dana.email, password: 'x'.repeat(72) }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(users.verifyCredentials).toHaveBeenCalledTimes(1);
  });
});

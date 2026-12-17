import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import { NotFoundError } from '../../src/common/errors/index.js';
import type { UserService } from '../../src/modules/users/user.service.js';
import { createUsersController } from '../../src/modules/users/users.controller.js';

describe('users controller', () => {
  it('me throws NotFoundError "User not found." when the user vanished after authenticate', async () => {
    const service = { getById: vi.fn().mockResolvedValue(null) } as unknown as UserService;
    const controller = createUsersController(service);
    await expect(controller.me({ user: { id: 'x' } }, {} as Response)).rejects.toThrow(
      new NotFoundError('User not found.'),
    );
  });
});

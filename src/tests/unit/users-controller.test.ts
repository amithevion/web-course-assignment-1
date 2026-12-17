import type { Request, Response } from 'express';
import { NotFoundError } from '../../common/errors';
import { UserController } from '../../controllers/user_controller';
import * as userService from '../../services/user_service';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('users controller', () => {
  it('me throws NotFoundError "User not found." when the user vanished after authenticate', async () => {
    jest.spyOn(userService, 'getUserById').mockResolvedValue(null);
    const controller = new UserController();
    await expect(
      controller.me({ user: { id: 'x', role: 'user' } } as Request, {} as Response),
    ).rejects.toThrow(new NotFoundError('User not found.'));
  });
});

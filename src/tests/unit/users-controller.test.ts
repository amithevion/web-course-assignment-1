import type { Response } from 'express';
import { NotFoundError } from '../../common/errors';
import { UsersController } from '../../controllers/users_controller';
import * as userService from '../../services/user_service';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('users controller', () => {
  it('me throws NotFoundError "User not found." when the user vanished after authenticate', async () => {
    jest.spyOn(userService, 'getUserById').mockResolvedValue(null);
    const controller = new UsersController();
    await expect(controller.me({ user: { id: 'x' } }, {} as Response)).rejects.toThrow(
      new NotFoundError('User not found.'),
    );
  });
});

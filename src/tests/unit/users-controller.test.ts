import type { Response } from 'express';
import { NotFoundError } from '../../common/errors/index';
import type { UserService } from '../../modules/users/user.service';
import { createUsersController } from '../../modules/users/users.controller';

describe('users controller', () => {
  it('me throws NotFoundError "User not found." when the user vanished after authenticate', async () => {
    const service = { getById: jest.fn().mockResolvedValue(null) } as unknown as UserService;
    const controller = createUsersController(service);
    await expect(controller.me({ user: { id: 'x' } }, {} as Response)).rejects.toThrow(
      new NotFoundError('User not found.'),
    );
  });
});

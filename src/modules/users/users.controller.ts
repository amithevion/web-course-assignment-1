import type { Response } from 'express';
import { NotFoundError } from '../../common/errors/index.js';
import type { UserService } from './user.service.js';
import { USER_NOT_FOUND_MESSAGE } from './users.messages.js';

type WithUser = { user: { id: string } };

export function createUsersController(service: UserService) {
  return {
    async me(req: WithUser, res: Response): Promise<void> {
      const profile = await service.getById(req.user.id);
      // authenticate just found this user; null only if it was deleted in between.
      if (!profile) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
      res.status(200).json(profile);
    },
  };
}

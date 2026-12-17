import type { Request, Response } from 'express';
import type { HydratedDocument } from 'mongoose';
import { NotFoundError } from '../common/errors';
import { USER_NOT_FOUND_MESSAGE } from '../common/messages';
import User from '../models/user_model';
import type { IUser } from '../models/user_model';
import { getUserById, toUserDto } from '../services/user_service';
import { BaseController } from './base_controller';

/**
 * Users. The inherited CRUD handlers answer with `UserDto`, so a password hash never leaves.
 * Half B's admin routes (list, role change, delete) build on them and on `userAdmin`.
 */
export class UserController extends BaseController<IUser> {
  notFoundMessage = USER_NOT_FOUND_MESSAGE;

  constructor() {
    super(User);
  }

  protected override toDto(doc: HydratedDocument<IUser>): unknown {
    return toUserDto(doc);
  }

  protected override listSort(): Record<string, 1 | -1> {
    return { createdAt: 1, _id: 1 };
  }

  async me(req: Request, res: Response): Promise<void> {
    const profile = await getUserById(req.user!.id);
    // authenticate just found this user; null only if it was deleted in between.
    if (!profile) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
    res.status(200).json(profile);
  }
}

const userController = new UserController();

export default userController;

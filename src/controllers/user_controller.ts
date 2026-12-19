import { Request, Response } from 'express';
import { USER_NOT_FOUND_MESSAGE } from '../common/messages';
import { errorMessage, sendError } from '../common/send_error';
import { getReviewCascade } from '../contracts/registry';
import User from '../models/user_model';
import { IUser } from '../models/user_model';
import { RoleBody } from '../schemas/admin_schemas';
import { userAdmin } from '../services/user_service';
import { BaseController } from './base_controller';

/**
 * Users. The inherited CRUD handlers send the stored user document; the schema's `toJSON` drops
 * `password` and `refresh_tokens`, so a hash never leaves (INV-8). Half B's admin routes (list,
 * role change, delete) build on them and on `userAdmin`.
 */
export class UserController extends BaseController<IUser> {
  notFoundMessage = USER_NOT_FOUND_MESSAGE;

  constructor() {
    super(User);
  }

  protected override listSort(): Record<string, 1 | -1> {
    return { createdAt: 1, _id: 1 };
  }

  async me(req: Request, res: Response): Promise<void> {
    console.log('me');
    try {
      const user = await User.findById(req.user!._id);
      // authenticate just found this user; null only if it was deleted in between.
      if (user == null) return void sendError(res, USER_NOT_FOUND_MESSAGE, 404);
      res.status(200).json(user);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  // Admin handlers (Half B, pair contract 3.4): the route lines put authorize('admin') before them.

  /** `GET /users`: every user, oldest first, without secrets. */
  async listUsers(_req: Request, res: Response): Promise<void> {
    console.log('listUsers');
    try {
      res.status(200).json(await userAdmin.list());
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  /** `PUT /users/:id/role`: the user with the new role, or 404. */
  async setRole(req: Request, res: Response): Promise<void> {
    console.log('setRole');
    try {
      const { role } = req.body as RoleBody;
      const user = await userAdmin.setRole(String(req.params.id), role);
      if (user == null) return void sendError(res, USER_NOT_FOUND_MESSAGE, 404);
      res.status(200).json(user);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  /** `DELETE /users/:id`: the user and every review they wrote (the ratings follow), or 404. */
  async removeUser(req: Request, res: Response): Promise<void> {
    console.log('removeUser');
    try {
      const id = String(req.params.id);
      if (!(await userAdmin.remove(id))) return void sendError(res, USER_NOT_FOUND_MESSAGE, 404);
      await getReviewCascade().removeAllByUser(id);
      res.status(204).end();
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }
}

const userController = new UserController();

export default userController;

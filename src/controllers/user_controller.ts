import { Request, Response } from 'express';
import httpStatus from 'http-status';
import {
  DELETE_SELF_MESSAGE,
  DEMOTE_SELF_MESSAGE,
  USER_NOT_FOUND_MESSAGE,
} from '../common/messages';
import { logError } from '../common/log_error';
import { pagingOf, toPage } from '../common/paging';
import { sendCaughtError, sendError } from '../common/send_error';
import { getReviewCascade } from '../contracts/registry';
import User from '../models/user_model';
import { IUser } from '../models/user_model';
import { RoleBody } from '../schemas/admin_schemas';
import { userAdmin } from '../services/user_service';
import { BaseController } from './base_controller';

// The id in the path may be written in upper case.
const isSelf = (req: Request) => String(req.params.id).toLowerCase() === req.user!._id;

export class UserController extends BaseController<IUser> {
  notFoundMessage = USER_NOT_FOUND_MESSAGE;

  constructor() {
    super(User);
  }

  protected override listSort(): Record<string, 1 | -1> {
    return { createdAt: 1, _id: 1 };
  }

  async me(req: Request, res: Response): Promise<void> {
    try {
      const user = await User.findById(req.user!._id);
      if (user == null) return void sendError(res, USER_NOT_FOUND_MESSAGE, httpStatus.NOT_FOUND);
      res.status(httpStatus.OK).json(user);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async removeMe(req: Request, res: Response): Promise<void> {
    try {
      const { _id: id, role } = req.user!;
      if (role === 'admin') return void sendError(res, DELETE_SELF_MESSAGE, httpStatus.FORBIDDEN);
      if (!(await userAdmin.remove(id)))
        return void sendError(res, USER_NOT_FOUND_MESSAGE, httpStatus.NOT_FOUND);
      await getReviewCascade().removeAllByUser(id);
      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async listUsers(req: Request, res: Response): Promise<void> {
    try {
      const paging = pagingOf(req.query);
      const { users, total } = await userAdmin.list(paging);
      res.status(httpStatus.OK).json(toPage(users, total, paging));
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async setRole(req: Request, res: Response): Promise<void> {
    try {
      const { role } = req.body as RoleBody;
      if (role !== 'admin' && isSelf(req))
        return void sendError(res, DEMOTE_SELF_MESSAGE, httpStatus.FORBIDDEN);
      const user = await userAdmin.setRole(String(req.params.id), role);
      if (user == null) return void sendError(res, USER_NOT_FOUND_MESSAGE, httpStatus.NOT_FOUND);
      res.status(httpStatus.OK).json(user);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async removeUser(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      if (isSelf(req)) return void sendError(res, DELETE_SELF_MESSAGE, httpStatus.FORBIDDEN);
      if (!(await userAdmin.remove(id)))
        return void sendError(res, USER_NOT_FOUND_MESSAGE, httpStatus.NOT_FOUND);
      await getReviewCascade().removeAllByUser(id);
      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }
}

const userController = new UserController();

export default userController;

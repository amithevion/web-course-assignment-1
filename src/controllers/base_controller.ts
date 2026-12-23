import { Request, Response } from 'express';
import httpStatus from 'http-status';
import { HydratedDocument, Model, QueryFilter } from 'mongoose';
import { logError } from '../common/log_error';
import { pagingOf, skipOf, toPage } from '../common/paging';
import { sendCaughtError, sendError } from '../common/send_error';

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

export class BaseController<T> {
  model: Model<T>;
  notFoundMessage = 'Not found';

  constructor(model: Model<T>) {
    this.model = model;
  }

  protected listFilter(_req: Request): QueryFilter<T> {
    return {};
  }

  protected listSort(_req: Request): Record<string, 1 | -1> {
    return { createdAt: -1, _id: -1 };
  }

  protected async findDoc(id: string): Promise<HydratedDocument<T> | null> {
    if (!OBJECT_ID.test(id)) return null;
    return this.model.findById(id);
  }

  async getAll(req: Request, res: Response): Promise<void> {
    try {
      const paging = pagingOf(req.query);
      const filter = this.listFilter(req);
      const [objs, total] = await Promise.all([
        this.model.find(filter).sort(this.listSort(req)).skip(skipOf(paging)).limit(paging.limit),
        this.model.countDocuments(filter),
      ]);
      res.status(httpStatus.OK).json(toPage(objs, total, paging));
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async getById(req: Request, res: Response): Promise<void> {
    try {
      const obj = await this.findDoc(String(req.params.id));
      if (obj == null) return void sendError(res, this.notFoundMessage, httpStatus.NOT_FOUND);
      res.status(httpStatus.OK).json(obj);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async post(req: Request, res: Response): Promise<void> {
    const obj = new this.model(req.body);
    try {
      const savedObj = await obj.save();
      res.status(httpStatus.CREATED).location(`${req.baseUrl}/${savedObj._id}`).json(savedObj);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const obj = OBJECT_ID.test(id)
        ? await this.model.findByIdAndUpdate(id, req.body, {
            returnDocument: 'after',
            runValidators: true,
          })
        : null;
      if (obj == null) return void sendError(res, this.notFoundMessage, httpStatus.NOT_FOUND);
      res.status(httpStatus.OK).json(obj);
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }

  async del(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const obj = OBJECT_ID.test(id) ? await this.model.findByIdAndDelete(id) : null;
      if (obj == null) return void sendError(res, this.notFoundMessage, httpStatus.NOT_FOUND);
      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      logError(error);
      sendCaughtError(res, error);
    }
  }
}

const createController = <T>(model: Model<T>) => new BaseController<T>(model);

export default createController;

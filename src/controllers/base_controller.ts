import type { Request, Response } from 'express';
import type { HydratedDocument, Model, QueryFilter } from 'mongoose';
import { errorMessage, sendError } from '../common/send_error';

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/**
 * One controller class for every resource, as in lecture 01 C: it holds the Mongoose model of
 * the resource and gives it the CRUD handlers. A resource's own controller extends it and
 * overrides the handlers whose rules differ (ownership, rating totals, a filtered list).
 *
 * Each handler sends the stored document (or an array of them) as it is and catches its own
 * errors with `sendError`, as in lecture 01 B/C and 02 A s21. The handlers read `req.params`,
 * `req.query` and `req.body` (the `validate` middleware has already replaced them with the parsed
 * values). They use `this`, so bind them when passing them to a route:
 * `router.get('/:id', controller.getById.bind(controller))`.
 */
export class BaseController<T> {
  model: Model<T>;
  /** The 404 text for an id that matches nothing; a resource controller overrides it. */
  notFoundMessage = 'Not found';

  constructor(model: Model<T>) {
    this.model = model;
  }

  /** The filter of `getAll`; override it for a list that is narrower than the collection. */
  protected listFilter(_req: Request): QueryFilter<T> {
    return {};
  }

  protected listSort(): Record<string, 1 | -1> {
    return { createdAt: -1, _id: -1 };
  }

  /** The id that was asked for, or null for a malformed one (never a Mongoose CastError). */
  protected async findDoc(id: string): Promise<HydratedDocument<T> | null> {
    if (!OBJECT_ID.test(id)) return null;
    return this.model.findById(id);
  }

  async getAll(req: Request, res: Response): Promise<void> {
    console.log('getAll');
    try {
      const objs = await this.model.find(this.listFilter(req)).sort(this.listSort());
      res.status(200).json(objs);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  async getById(req: Request, res: Response): Promise<void> {
    console.log('getById');
    try {
      const obj = await this.findDoc(String(req.params.id));
      if (obj == null) return void sendError(res, this.notFoundMessage, 404);
      res.status(200).json(obj);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  async post(req: Request, res: Response): Promise<void> {
    console.log(req.body);
    const obj = new this.model(req.body);
    try {
      const savedObj = await obj.save();
      res.status(201).json(savedObj);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    console.log('update');
    try {
      const id = String(req.params.id);
      const obj = OBJECT_ID.test(id)
        ? await this.model.findByIdAndUpdate(id, req.body, {
            returnDocument: 'after',
            runValidators: true,
          })
        : null;
      if (obj == null) return void sendError(res, this.notFoundMessage, 404);
      res.status(200).json(obj);
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }

  async del(req: Request, res: Response): Promise<void> {
    console.log('del');
    try {
      const id = String(req.params.id);
      const obj = OBJECT_ID.test(id) ? await this.model.findByIdAndDelete(id) : null;
      if (obj == null) return void sendError(res, this.notFoundMessage, 404);
      res.status(204).end();
    } catch (error) {
      console.log(error);
      sendError(res, errorMessage(error));
    }
  }
}

const createController = <T>(model: Model<T>) => new BaseController<T>(model);

export default createController;

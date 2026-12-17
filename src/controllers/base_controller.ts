import type { Request, Response } from 'express';
import type { HydratedDocument, Model, QueryFilter } from 'mongoose';
import { NotFoundError } from '../common/errors';
import { parsePaging, toPage } from '../common/paging';
import type { Paging } from '../common/paging';

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** The parsed request (`req.validated`, set by `validate`) when a route has one; raw input otherwise. */
type Validated = { params?: { id?: string }; query?: Paging; body?: unknown };

/**
 * One controller class for every resource, as in lecture 01 C: it holds the Mongoose model of
 * the resource and gives it the CRUD handlers. A resource's own controller extends it and
 * overrides the handlers whose rules differ (ownership, rating totals, hidden fields).
 *
 * The handlers use `this`, so bind them when passing them to a route:
 * `handler: controller.getById.bind(controller)`.
 */
export class BaseController<T> {
  constructor(
    protected readonly model: Model<T>,
    /** The 404 text for an id that matches nothing. */
    protected readonly notFoundMessage = 'Not found.',
  ) {}

  /** Maps a stored document to its public shape. Override it to hide or rename fields. */
  protected toDto(doc: HydratedDocument<T>): unknown {
    const { _id, ...fields } = doc.toObject({ versionKey: false }) as Record<string, unknown>;
    return { id: String(_id), ...fields };
  }

  /** The filter of `getAll`; override it for a list that is narrower than the collection. */
  protected listFilter(_req: Request): QueryFilter<T> {
    return {};
  }

  protected listSort(): Record<string, 1 | -1> {
    return { createdAt: -1, _id: -1 };
  }

  protected idOf(req: Request): string {
    return (
      (req as Request & { validated?: Validated }).validated?.params?.id ?? String(req.params.id)
    );
  }

  /** The id that was asked for, or null for a malformed one (never a Mongoose CastError). */
  protected async findDoc(id: string): Promise<HydratedDocument<T> | null> {
    if (!OBJECT_ID.test(id)) return null;
    return this.model.findById(id);
  }

  /** One page of documents, newest first by default, in the list envelope (AD-8). */
  protected async pageOf(filter: QueryFilter<T>, { page, limit, skip }: Paging) {
    const [docs, total] = await Promise.all([
      this.model.find(filter).sort(this.listSort()).skip(skip).limit(limit),
      this.model.countDocuments(filter),
    ]);
    return toPage(
      docs.map((doc) => this.toDto(doc as HydratedDocument<T>)),
      total,
      page,
      limit,
    );
  }

  async getAll(req: Request, res: Response): Promise<void> {
    const paging = (req as Request & { validated?: Validated }).validated?.query;
    res.status(200).json(await this.pageOf(this.listFilter(req), paging ?? parsePaging(req.query)));
  }

  async getById(req: Request, res: Response): Promise<void> {
    const doc = await this.findDoc(this.idOf(req));
    if (!doc) throw new NotFoundError(this.notFoundMessage);
    res.status(200).json(this.toDto(doc));
  }

  async create(req: Request, res: Response): Promise<void> {
    const body = (req as Request & { validated?: Validated }).validated?.body ?? req.body;
    const doc = await this.model.create(body);
    res.status(201).json(this.toDto(doc as HydratedDocument<T>));
  }

  async update(req: Request, res: Response): Promise<void> {
    const body = (req as Request & { validated?: Validated }).validated?.body ?? req.body;
    const id = this.idOf(req);
    const doc = OBJECT_ID.test(id)
      ? await this.model.findByIdAndUpdate(id, body, {
          returnDocument: 'after',
          runValidators: true,
        })
      : null;
    if (!doc) throw new NotFoundError(this.notFoundMessage);
    res.status(200).json(this.toDto(doc as HydratedDocument<T>));
  }

  async del(req: Request, res: Response): Promise<void> {
    const id = this.idOf(req);
    const doc = OBJECT_ID.test(id) ? await this.model.findByIdAndDelete(id) : null;
    if (!doc) throw new NotFoundError(this.notFoundMessage);
    res.status(204).end();
  }
}

import express, { Router } from 'express';
import mongoose, { Schema } from 'mongoose';
import request from 'supertest';
import { BaseController } from '../../controllers/base_controller';
import { errorHandler } from '../../common/error_handler';
import { setupTestDb } from '../helpers';

// E01-REQ-26: one generic controller class gives CRUD to any Mongoose model. A scratch model
// stands in for a resource here, so the tests do not depend on users or reviews.

setupTestDb();

interface WidgetAttrs {
  name: string;
  size: number;
  createdAt: Date;
}

const widgetSchema = new Schema<WidgetAttrs>(
  { name: { type: String, required: true }, size: Number },
  { timestamps: true },
);
const WidgetModel =
  (mongoose.models.Widget as mongoose.Model<WidgetAttrs> | undefined) ??
  mongoose.model<WidgetAttrs>('Widget', widgetSchema);

class WidgetController extends BaseController<WidgetAttrs> {
  notFoundMessage = 'Widget not found.';

  constructor() {
    super(WidgetModel);
  }
}

const controller = new WidgetController();

// The handlers use `this`, so each is bound when it goes to a route (lecture 01 C).
const router = Router();
router.get('/', controller.getAll.bind(controller));
router.get('/:id', controller.getById.bind(controller));
router.post('/', controller.post.bind(controller));
router.put('/:id', controller.update.bind(controller));
router.delete('/:id', controller.del.bind(controller));
const app = express().use(express.json()).use('/widgets', router).use(errorHandler);

const newId = () => new mongoose.Types.ObjectId().toHexString();

describe('BaseController', () => {
  it('holds the model it was built with', () => {
    expect((controller as unknown as { model: unknown }).model).toBe(WidgetModel);
  });

  it('create answers 201 with the stored document, id instead of _id and no __v', async () => {
    const res = await request(app).post('/widgets').send({ name: 'Cog', size: 3 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Cog', size: 3 });
    expect(res.body.id).toMatch(/^[0-9a-f]{24}$/);
    expect(res.body).not.toHaveProperty('_id');
    expect(res.body).not.toHaveProperty('__v');
    expect(await WidgetModel.countDocuments()).toBe(1);
  });

  it('getById answers 200 with the document, and 404 with the controller message otherwise', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog' });
    const found = await request(app).get(`/widgets/${created.id}`);
    expect(found.status).toBe(200);
    expect(found.body).toEqual(created);
    for (const id of [newId(), 'nope']) {
      const missing = await request(app).get(`/widgets/${id}`);
      expect(missing.status).toBe(404);
      expect(missing.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Widget not found.' } });
    }
  });

  it('getAll answers one page, newest first, in the list envelope', async () => {
    for (const name of ['a', 'b', 'c']) await request(app).post('/widgets').send({ name });
    const res = await request(app).get('/widgets?page=1&limit=2');
    expect(res.status).toBe(200);
    expect(res.body.data.map((widget: { name: string }) => widget.name)).toEqual(['c', 'b']);
    expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    const second = await request(app).get('/widgets?page=2&limit=2');
    expect(second.body.data.map((widget: { name: string }) => widget.name)).toEqual(['a']);
  });

  it('getAll without query values uses the paging defaults, and rejects a bad page with 400', async () => {
    const res = await request(app).get('/widgets');
    expect(res.body).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    expect((await request(app).get('/widgets?page=0')).status).toBe(400);
  });

  it('update answers 200 with the changed document, validates, and 404s an unknown id', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog', size: 1 });
    const res = await request(app).put(`/widgets/${created.id}`).send({ size: 9 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.id, name: 'Cog', size: 9 });
    expect((await request(app).put(`/widgets/${newId()}`).send({ size: 1 })).status).toBe(404);
    expect((await request(app).put('/widgets/nope').send({ size: 1 })).status).toBe(404);
  });

  it('del answers 204 and removes the document, then 404', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog' });
    const res = await request(app).delete(`/widgets/${created.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await WidgetModel.countDocuments()).toBe(0);
    expect((await request(app).delete(`/widgets/${created.id}`)).status).toBe(404);
    expect((await request(app).delete('/widgets/nope')).status).toBe(404);
  });

  it('a subclass overrides the pieces whose rules differ', async () => {
    class Hidden extends BaseController<WidgetAttrs> {
      constructor() {
        super(WidgetModel);
      }
      protected override toDto(doc: mongoose.HydratedDocument<WidgetAttrs>): unknown {
        return { id: doc.id, label: doc.name.toUpperCase() };
      }
      protected override listSort(): Record<string, 1 | -1> {
        return { name: 1 };
      }
    }
    const custom = new Hidden();
    const other = express()
      .get('/', (req, res) => custom.getAll(req, res))
      .use(errorHandler);
    await WidgetModel.create([{ name: 'b' }, { name: 'a' }]);
    const res = await request(other).get('/');
    expect(res.body.data.map((widget: { label: string }) => widget.label)).toEqual(['A', 'B']);
    expect(res.body.data[0]).not.toHaveProperty('name');
  });
});

import express, { Router } from 'express';
import mongoose, { Schema } from 'mongoose';
import request from 'supertest';
import { pagingQuerySchema } from '../../common/paging';
import { validate } from '../../common/validate';
import createController, { BaseController } from '../../controllers/base_controller';
import appPromise from '../../app';

beforeAll(async () => {
  await appPromise;
  await Promise.all([WidgetModel.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([WidgetModel.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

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

const router = Router();
router.get('/', validate({ query: pagingQuerySchema }), controller.getAll.bind(controller));
router.get('/:id', controller.getById.bind(controller));
router.post('/', controller.post.bind(controller));
router.put('/:id', controller.update.bind(controller));
router.delete('/:id', controller.del.bind(controller));
const app = express().use(express.json()).use('/widgets', router);

const newId = () => new mongoose.Types.ObjectId().toHexString();

describe('BaseController', () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => log.mockRestore());

  test('holds the model it was built with', () => {
    expect(controller.model).toBe(WidgetModel);
  });

  test('createController builds a plain controller for a model, with the default 404 text', () => {
    const plain = createController(WidgetModel);
    expect(plain).toBeInstanceOf(BaseController);
    expect(plain.model).toBe(WidgetModel);
    expect(plain.notFoundMessage).toBe('Not found');
  });

  test('post answers 201 with the stored document as stored: _id and __v stay', async () => {
    const res = await request(app).post('/widgets').send({ name: 'Cog', size: 3 });
    expect(res.statusCode).toEqual(201);
    expect(res.body).toMatchObject({ name: 'Cog', size: 3, __v: 0 });
    expect(res.body._id).toMatch(/^[0-9a-f]{24}$/);
    expect(res.body).not.toHaveProperty('id');
    expect(await WidgetModel.countDocuments()).toBe(1);
  });

  test('post answers a validation failure with 400 and { status: "fail", message }', async () => {
    const res = await request(app).post('/widgets').send({ size: 3 });
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toBe('fail');
    expect(res.body.message).toMatch(/name/);
    expect(await WidgetModel.countDocuments()).toBe(0);
  });

  test('getById answers 200 with the document, and 404 with the controller message otherwise', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog' });
    const found = await request(app).get(`/widgets/${created._id}`);
    expect(found.statusCode).toEqual(200);
    expect(found.body).toEqual(created);
    for (const id of [newId(), 'nope']) {
      const missing = await request(app).get(`/widgets/${id}`);
      expect(missing.statusCode).toEqual(404);
      expect(missing.body).toEqual({ status: 'fail', message: 'Widget not found.' });
    }
  });

  test('getAll answers one page, newest first, with the totals', async () => {
    for (const name of ['a', 'b', 'c']) await request(app).post('/widgets').send({ name });
    const res = await request(app).get('/widgets?page=1&limit=2');
    expect(res.statusCode).toEqual(200);
    expect(res.body.data.map((widget: { name: string }) => widget.name)).toEqual(['c', 'b']);
    expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
  });

  test('getAll of an empty collection is an empty page', async () => {
    const res = await request(app).get('/widgets');
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  test('update answers 200 with the changed document, and 404s an unknown id', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog', size: 1 });
    const res = await request(app).put(`/widgets/${created._id}`).send({ size: 9 });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({ _id: created._id, name: 'Cog', size: 9 });
    expect((await request(app).put(`/widgets/${newId()}`).send({ size: 1 })).statusCode).toEqual(
      404,
    );
    expect((await request(app).put('/widgets/nope').send({ size: 1 })).statusCode).toEqual(404);
  });

  test('update runs the schema validators and answers 400', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog' });
    const res = await request(app).put(`/widgets/${created._id}`).send({ name: null });
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toBe('fail');
  });

  test('del answers 204 and removes the document, then 404', async () => {
    const { body: created } = await request(app).post('/widgets').send({ name: 'Cog' });
    const res = await request(app).delete(`/widgets/${created._id}`);
    expect(res.statusCode).toEqual(204);
    expect(res.text).toBe('');
    expect(await WidgetModel.countDocuments()).toBe(0);
    expect((await request(app).delete(`/widgets/${created._id}`)).statusCode).toEqual(404);
    expect((await request(app).delete('/widgets/nope')).statusCode).toEqual(404);
  });

  test('every handler catches a database error and answers 500 without its text', async () => {
    const failure = new Error('database down');
    jest.spyOn(WidgetModel, 'find').mockImplementationOnce(() => {
      throw failure;
    });
    const res = await request(app).get('/widgets');
    expect(res.statusCode).toEqual(500);
    expect(res.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
    jest.spyOn(WidgetModel.prototype, 'save').mockRejectedValueOnce(failure);
    expect((await request(app).post('/widgets').send({ name: 'x' })).statusCode).toEqual(500);
    jest.spyOn(WidgetModel, 'findByIdAndDelete').mockImplementationOnce(() => {
      throw failure;
    });
    expect((await request(app).delete(`/widgets/${newId()}`)).statusCode).toEqual(500);
    jest.restoreAllMocks();
  });

  test('getById, update and del also answer a database error with 500', async () => {
    const failure = new Error('database down');
    jest.spyOn(WidgetModel, 'findById').mockImplementationOnce(() => {
      throw failure;
    });
    const read = await request(app).get(`/widgets/${newId()}`);
    expect(read).toMatchObject({ status: 500, body: { status: 'fail' } });
    jest.spyOn(WidgetModel, 'findByIdAndUpdate').mockImplementationOnce(() => {
      throw failure;
    });
    const update = await request(app).put(`/widgets/${newId()}`).send({ size: 1 });
    expect(update.statusCode).toEqual(500);
    jest.restoreAllMocks();
  });

  test('a subclass overrides the pieces whose rules differ: the filter and the order', async () => {
    class Named extends BaseController<WidgetAttrs> {
      constructor() {
        super(WidgetModel);
      }
      protected override listFilter(req: express.Request) {
        return req.query.name ? { name: String(req.query.name) } : {};
      }
      protected override listSort(): Record<string, 1 | -1> {
        return { name: 1 };
      }
    }
    const custom = new Named();
    const other = express().get('/', (req, res) => custom.getAll(req, res));
    await WidgetModel.create([{ name: 'b' }, { name: 'a' }, { name: 'b', size: 2 }]);
    const sorted = await request(other).get('/');
    expect(sorted.body.data.map((widget: { name: string }) => widget.name)).toEqual([
      'a',
      'b',
      'b',
    ]);
    const filtered = await request(other).get('/?name=a');
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].name).toBe('a');
  });
});

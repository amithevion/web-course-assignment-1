import express, { Router } from 'express';
import mongoose, { Schema } from 'mongoose';
import request from 'supertest';
import { BaseController } from '../../controllers/base_controller';
import { errorHandler } from '../../common/error_handler';
import appPromise from '../../app';

// Story 1.5 review follow-up 3: Mongoose ValidationError and CastError are bad data, so
// BaseController post and update (which pass the body straight to Mongoose) answer 400 with
// `{ status: 'fail', message }` in plain text (`errorMessage`), never 500. A throwaway model and route stand in for a resource.

beforeAll(async () => {
  await appPromise;
  await Promise.all([GadgetModel.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([GadgetModel.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

interface GadgetAttrs {
  name: string;
  size: number;
  kind: 'small' | 'large';
  owner: mongoose.Types.ObjectId;
}

const gadgetSchema = new Schema<GadgetAttrs>({
  name: { type: String, required: true, minlength: 2 },
  size: { type: Number, min: 1 },
  kind: { type: String, enum: ['small', 'large'] },
  owner: { type: Schema.Types.ObjectId },
});
const GadgetModel =
  (mongoose.models.Gadget as mongoose.Model<GadgetAttrs> | undefined) ??
  mongoose.model<GadgetAttrs>('Gadget', gadgetSchema);

const controller = new BaseController<GadgetAttrs>(GadgetModel);
controller.notFoundMessage = 'Gadget not found.';
const router = Router();
router.post('/', controller.post.bind(controller));
router.put('/:id', controller.update.bind(controller));
router.get('/by-owner/:owner', async (req, res) => {
  res.json(await GadgetModel.find({ owner: req.params.owner }));
});
const app = express().use(express.json()).use('/gadgets', router).use(errorHandler);

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Mongoose errors are a 400 with plain text', () => {
  test('maps a ValidationError from create, with one sentence per field', async () => {
    const res = await request(app).post('/gadgets').send({ size: 0, kind: 'huge' });
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toBe('fail');
    expect(res.body.message).toContain('name is required.');
    expect(res.body.message).toContain('size is out of range.');
    expect(res.body.message).toContain('kind is not an allowed value.');
    expect(Object.keys(res.body).sort()).toEqual(['message', 'status']);
  });

  test('maps a cast failure inside create (a ValidationError holding a CastError)', async () => {
    const res = await request(app).post('/gadgets').send({ name: 'Dial', size: 'big' });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'size must be a number.' });
  });

  test('maps a CastError thrown by update', async () => {
    const created = await GadgetModel.create({ name: 'Dial', size: 2 });
    const res = await request(app).put(`/gadgets/${created.id}`).send({ size: 'big' });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'size must be a number.' });
  });

  test('maps a ValidationError thrown by update validators', async () => {
    const created = await GadgetModel.create({ name: 'Dial', size: 2 });
    const res = await request(app).put(`/gadgets/${created.id}`).send({ name: 'x' });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'name has the wrong length.' });
  });

  test('names a bad id as "id" and says it must be a valid id', async () => {
    const res = await request(app).get('/gadgets/by-owner/not-an-id');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'owner must be a valid id.' });
    expect(JSON.stringify(res.body)).not.toMatch(/cast to|ObjectId failed/i);
  });

  test('still answers a good request', async () => {
    const res = await request(app).post('/gadgets').send({ name: 'Dial', size: 2 });
    expect(res.statusCode).toEqual(201);
  });

  test('keeps a real failure a 500', async () => {
    const boom = express()
      .get('/boom', () => {
        throw new TypeError('disk on fire');
      })
      .use(errorHandler);
    const res = await request(boom).get('/boom');
    expect(res.statusCode).toEqual(500);
    expect(res.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
  });
});

describe('Mongoose errors built by hand', () => {
  const thrower = (error: unknown) =>
    express()
      .get('/x', () => {
        throw error;
      })
      .use(errorHandler);

  test('maps a CastError on _id to the word "id"', async () => {
    const error = new mongoose.Error.CastError('ObjectId', 'abc', '_id');
    const res = await request(thrower(error)).get('/x');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  test('keeps the text of a custom validator', async () => {
    const error = new mongoose.Error.ValidationError();
    error.addError(
      'email',
      new mongoose.Error.ValidatorError({ path: 'email', message: 'Email is not allowed here.' }),
    );
    const res = await request(thrower(error)).get('/x');
    expect(res.body).toEqual({ status: 'fail', message: 'Email is not allowed here.' });
  });

  test('says "<path> is invalid." for a validator that has no message of its own, never Mongoose’s raw text', async () => {
    const schema = new Schema<{ code: string }>({
      code: { type: String, validate: (value: string) => value !== 'bad' },
    });
    const Model = mongoose.model('RawValidatorProbe', schema);
    const error = await Model.create({ code: 'bad' }).catch((caught: unknown) => caught);
    expect((error as Error).message).toMatch(/Validator failed for path `code`/);
    const res = await request(thrower(error)).get('/x');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'code is invalid.' });
    expect(JSON.stringify(res.body)).not.toMatch(/Validator failed|`|bad/);
  });

  test('says "<path> is invalid." for any other kind that has no plain text of its own', async () => {
    const error = new mongoose.Error.ValidationError();
    error.addError(
      'size',
      new mongoose.Error.ValidatorError({
        path: 'size',
        type: 'something-new',
        value: 7,
        message: 'Path `size` (7) failed on something-new.',
      }),
    );
    const res = await request(thrower(error)).get('/x');
    expect(res.body).toEqual({ status: 'fail', message: 'size is invalid.' });
  });
});

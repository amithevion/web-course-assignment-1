import express, { Router } from 'express';
import mongoose, { Schema } from 'mongoose';
import request from 'supertest';
import { BaseController } from '../../controllers/base_controller';
import { errorHandler } from '../../common/error_handler';
import { setupTestDb } from '../helpers';

// Story 1.5 review follow-up 3: Mongoose ValidationError and CastError are bad data, so
// BaseController.create and update (which pass the body straight to Mongoose) answer 400
// VALIDATION_ERROR, never 500. A throwaway model and route stand in for a resource.

setupTestDb();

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

const details = (res: request.Response) =>
  res.body.error.details as { path: string; message: string }[];

describe('Mongoose errors are 400 VALIDATION_ERROR', () => {
  it('maps a ValidationError from create, with one detail per field', async () => {
    const res = await request(app).post('/gadgets').send({ size: 0, kind: 'huge' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('Request is invalid.');
    expect(details(res)).toEqual(
      expect.arrayContaining([
        { path: 'name', message: 'name is required.' },
        { path: 'size', message: 'size is out of range.' },
        { path: 'kind', message: 'kind is not an allowed value.' },
      ]),
    );
  });

  it('maps a cast failure inside create (a ValidationError holding a CastError)', async () => {
    const res = await request(app).post('/gadgets').send({ name: 'Dial', size: 'big' });
    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ path: 'size', message: 'size must be a number.' }]);
  });

  it('maps a CastError thrown by update', async () => {
    const created = await GadgetModel.create({ name: 'Dial', size: 2 });
    const res = await request(app).put(`/gadgets/${created.id}`).send({ size: 'big' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(details(res)).toEqual([{ path: 'size', message: 'size must be a number.' }]);
  });

  it('maps a ValidationError thrown by update validators', async () => {
    const created = await GadgetModel.create({ name: 'Dial', size: 2 });
    const res = await request(app).put(`/gadgets/${created.id}`).send({ name: 'x' });
    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ path: 'name', message: 'name has the wrong length.' }]);
  });

  it('names a bad id as "id" and says it must be a valid id', async () => {
    const res = await request(app).get('/gadgets/by-owner/not-an-id');
    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ path: 'owner', message: 'owner must be a valid id.' }]);
    expect(JSON.stringify(res.body)).not.toMatch(/cast to|ObjectId failed/i);
  });

  it('still answers a good request', async () => {
    const res = await request(app).post('/gadgets').send({ name: 'Dial', size: 2 });
    expect(res.status).toBe(201);
  });

  it('keeps a real failure a 500', async () => {
    const boom = express()
      .get('/boom', () => {
        throw new Error('disk on fire');
      })
      .use(errorHandler);
    const res = await request(boom).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });
});

describe('Mongoose errors built by hand', () => {
  const thrower = (error: unknown) =>
    express()
      .get('/x', () => {
        throw error;
      })
      .use(errorHandler);

  it('maps a CastError on _id to path "id"', async () => {
    const error = new mongoose.Error.CastError('ObjectId', 'abc', '_id');
    const res = await request(thrower(error)).get('/x');
    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ path: 'id', message: 'id must be a valid id.' }]);
  });

  it('keeps the text of a custom validator', async () => {
    const error = new mongoose.Error.ValidationError();
    error.addError(
      'email',
      new mongoose.Error.ValidatorError({ path: 'email', message: 'Email is not allowed here.' }),
    );
    const res = await request(thrower(error)).get('/x');
    expect(details(res)).toEqual([{ path: 'email', message: 'Email is not allowed here.' }]);
  });

  it('says "<path> is invalid." for a validator that has no message of its own, never Mongoose’s raw text', async () => {
    const schema = new Schema<{ code: string }>({
      code: { type: String, validate: (value: string) => value !== 'bad' },
    });
    const Model = mongoose.model('RawValidatorProbe', schema);
    const error = await Model.create({ code: 'bad' }).catch((caught: unknown) => caught);
    expect((error as Error).message).toMatch(/Validator failed for path `code`/);
    const res = await request(thrower(error)).get('/x');
    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ path: 'code', message: 'code is invalid.' }]);
    expect(JSON.stringify(res.body)).not.toMatch(/Validator failed|`|bad/);
  });

  it('says "<path> is invalid." for any other kind that has no plain text of its own', async () => {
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
    expect(details(res)).toEqual([{ path: 'size', message: 'size is invalid.' }]);
  });
});

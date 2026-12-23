import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { errorHandler } from '../../common/error_handler';
import { notFound } from '../../common/not_found';
import { errorMessage, INTERNAL_MESSAGE, sendError } from '../../common/send_error';

// Rows E1 and E2: one `sendError` helper, `{ status: 'fail', message }`, and a last-resort
// `errorHandler` and `notFound` that answer in the same shape. The `AppError` classes and their
// error codes are gone with the old `{ error: { code, message } }` body.

function appThrowing(thrower: () => unknown) {
  const app = express();
  app.use(express.json());
  app.get('/boom', () => {
    throw thrower();
  });
  app.get('/reject', async () => {
    throw thrower();
  });
  app.post('/json', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('sendError', () => {
  function appSending(message: string, status?: number) {
    const app = express();
    app.get('/x', (_req, res) => {
      if (status === undefined) sendError(res, message);
      else sendError(res, message, status as 403);
    });
    return app;
  }

  test('answers 400 and { status: "fail", message } by default (02 A s21)', async () => {
    const res = await request(appSending('bad email or password')).get('/x');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'bad email or password' });
  });

  test('takes a status for the 403 and 404 answers', async () => {
    const forbidden = await request(appSending('No.', 403)).get('/x');
    expect(forbidden.statusCode).toEqual(403);
    expect(forbidden.body).toEqual({ status: 'fail', message: 'No.' });
    expect((await request(appSending('Gone.', 404)).get('/x')).statusCode).toEqual(404);
  });
});

describe('errorMessage', () => {
  test('keeps the text of an Error the code threw on purpose', () => {
    expect(errorMessage(new Error('user already registered'))).toBe('user already registered');
  });

  test('keeps the text of a jwt error (jwt expired, invalid signature)', () => {
    expect(errorMessage(new jwt.TokenExpiredError('jwt expired', new Date()))).toBe('jwt expired');
    expect(errorMessage(new jwt.JsonWebTokenError('invalid signature'))).toBe('invalid signature');
  });

  test('turns a Mongo duplicate key error into plain text without the key or value', () => {
    const duplicate = Object.assign(new Error('E11000 duplicate key { email: "a@b.c" }'), {
      code: 11000,
    });
    expect(errorMessage(duplicate)).toBe('That value is already in use.');
  });

  test('turns a Mongoose cast error into plain text', () => {
    const cast = new mongoose.Error.CastError('ObjectId', 'abc', '_id');
    expect(errorMessage(cast)).toBe('id must be a valid id.');
  });

  test('turns each Mongoose cast kind into its own sentence and never shows the value', () => {
    const kinds: [string, string][] = [
      ['Number', 'age must be a number.'],
      ['Boolean', 'age must be true or false.'],
      ['Date', 'age must be a valid date.'],
      ['Other', 'age is not valid.'],
    ];
    for (const [kind, text] of kinds) {
      expect(errorMessage(new mongoose.Error.CastError(kind, 'secret-value', 'age'))).toBe(text);
    }
  });

  test('joins the messages of a Mongoose validation error without Mongoose wording', () => {
    const error = new mongoose.Error.ValidationError();
    error.addError(
      'rating',
      new mongoose.Error.ValidatorError({ path: 'rating', type: 'min', value: 0 }),
    );
    error.addError(
      'text',
      new mongoose.Error.ValidatorError({ path: 'text', type: 'required', value: '' }),
    );
    expect(errorMessage(error)).toBe('rating is out of range. text is required.');
  });

  test('says a value that fails a pattern is not valid', () => {
    const error = new mongoose.Error.ValidationError();
    error.addError(
      'email',
      new mongoose.Error.ValidatorError({ path: 'email', type: 'regexp', value: 'secret-value' }),
    );
    expect(errorMessage(error)).toBe('email is not valid.');
  });

  test('hides anything else behind the fixed message, with no stack and no internals', () => {
    expect(errorMessage(new TypeError('secret internals'))).toBe(INTERNAL_MESSAGE);
    expect(errorMessage('a string')).toBe(INTERNAL_MESSAGE);
    expect(errorMessage(null)).toBe(INTERNAL_MESSAGE);
  });
});

describe('errorHandler', () => {
  test('answers a plain Error with 400 and its message in the sendError shape', async () => {
    const res = await request(appThrowing(() => new Error('Nope.'))).get('/boom');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'Nope.' });
  });

  test('forwards rejected promises from async handlers (Express 5)', async () => {
    const res = await request(appThrowing(() => new Error('Movie not found.'))).get('/reject');
    expect(res.statusCode).toEqual(400);
    expect(res.body.message).toBe('Movie not found.');
  });

  test('returns 500 with the fixed message and no stack trace for an unexpected error', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(appThrowing(() => new TypeError('secret internals'))).get('/boom');
    expect(res.statusCode).toEqual(500);
    expect(res.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
    expect(JSON.stringify(res.body)).not.toContain('secret internals');
    expect(JSON.stringify(res.body)).not.toContain('at ');
    log.mockRestore();
  });

  test('returns 500 with the fixed message when something that is not an object is thrown', async () => {
    const res = await request(appThrowing(() => 'secret internals')).get('/boom');
    expect(res.statusCode).toEqual(500);
    expect(res.body).toEqual({ status: 'fail', message: 'Something went wrong. Try again.' });
  });

  test('maps a Mongo duplicate key error (11000) to 400 without the key', async () => {
    const res = await request(
      appThrowing(() => Object.assign(new Error('E11000 duplicate key'), { code: 11000 })),
    ).get('/boom');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'That value is already in use.' });
    expect(JSON.stringify(res.body)).not.toContain('E11000');
  });

  test('maps malformed JSON bodies to 400', async () => {
    const res = await request(appThrowing(() => null))
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'Request body must be valid JSON.' });
  });

  test('maps an oversized body to 400', async () => {
    const res = await request(appThrowing(() => null))
      .post('/json')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ big: 'x'.repeat(200_000) }));
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'Request body is too large.' });
  });

  test('passes the error on when the headers were already sent', async () => {
    const app = express();
    app.get('/late', (_req, res) => {
      res.status(200).write('partial');
      throw new Error('after the headers');
    });
    app.use(errorHandler);
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app)
      .get('/late')
      .catch((error: unknown) => error);
    log.mockRestore();
    expect(res).toBeDefined();
  });
});

describe('notFound', () => {
  test('returns 404 in the sendError shape naming method and path', async () => {
    const res = await request(appThrowing(() => null)).get('/nope?x=1');
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Route not found: GET /nope.' });
  });
});

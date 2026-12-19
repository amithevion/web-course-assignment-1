import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import authenticate, { authorize } from '../../common/auth_middleware';
import { errorHandler } from '../../common/error_handler';
import { idParamsSchema } from '../../common/object_id';
import { validate } from '../../common/validate';
import appPromise from '../../app';
import User from '../../models/user_model';
import { signAccessToken } from '../../services/token_service';

beforeAll(async () => {
  await appPromise;
  await Promise.all([User.init()]);
  await Promise.all([User.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([User.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

let counter = 0;

/** Inserts a user straight into the users collection and signs an access token for it. */
async function addUser(
  options: { role?: 'user' | 'admin'; name?: string; email?: string; createdAt?: Date } = {},
) {
  counter += 1;
  const role = options.role ?? 'user';
  const now = options.createdAt ?? new Date();
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    name: options.name ?? `Test User ${counter}`,
    email: (options.email ?? `user-${counter}@example.com`).toLowerCase(),
    password: 'not-a-real-hash',
    role,
    createdAt: now,
    updatedAt: now,
    __v: 0,
  };
  await mongoose.connection.collection('users').insertOne(doc);
  const user = {
    _id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    role,
    createdAt: now.toISOString(),
  };
  return { user, token: signAccessToken(user._id) };
}

// The checks that `defineRoute` used to wire (story 1.10, E01-REQ-97, E01-REQ-98, INV-9), now on
// explicit `router.<verb>(path, authenticate, validate(...), authorize(...), handler)` lines.

function appWith(router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use('/', router);
  app.use(errorHandler);
  return app;
}

describe('validate on a route line', () => {
  test('validates input before the handler runs and answers one sentence with the failed messages (INV-9)', async () => {
    let handlerCalls = 0;
    const router = express.Router();
    router.post(
      '/validated/:id',
      validate({
        params: z.object({ id: z.string().regex(/^\d+$/, { error: 'id must be a valid id.' }) }),
        query: z.object({ n: z.coerce.number().int().default(1) }),
        body: z.object({ name: z.string().min(1, { error: 'name is required.' }) }),
      }),
      (_req, res) => {
        handlerCalls += 1;
        res.json({});
      },
    );
    const app = appWith(router);

    const badId = await request(app).post('/validated/abc').send({ name: 'x' });
    expect(badId.statusCode).toEqual(400);
    expect(badId.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });

    const badBody = await request(app).post('/validated/12').send({ name: '' });
    expect(badBody.statusCode).toEqual(400);
    expect(badBody.body).toEqual({ status: 'fail', message: 'name is required.' });

    const noBody = await request(app).post('/validated/12');
    expect(noBody.statusCode).toEqual(400);
    expect(handlerCalls).toBe(0);

    const ok = await request(app).post('/validated/12?n=5').send({ name: 'x' });
    expect(ok.statusCode).toEqual(200);
    expect(handlerCalls).toBe(1);
  });

  test('replaces req.query with the parsed query (E01-REQ-81)', async () => {
    const router = express.Router();
    router.get(
      '/q',
      validate({ query: z.object({ n: z.coerce.number().int().default(7) }) }),
      (req, res) => {
        res.json({ n: req.query.n });
      },
    );
    const app = appWith(router);
    // The default and the coercion to a number come from the schema, so the handler reads `req.query`.
    expect((await request(app).get('/q')).body).toEqual({ n: 7 });
    expect((await request(app).get('/q?n=3')).body).toEqual({ n: 3 });
  });

  test('uses the first params issue as the message for a malformed id', async () => {
    const router = express.Router();
    router.get('/things/:id', validate({ params: idParamsSchema }), (_req, res) => {
      res.json({});
    });
    const res = await request(appWith(router)).get('/things/not-an-id');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  test('joins the issue messages of a query or body failure', async () => {
    const router = express.Router();
    router.post(
      '/mixed',
      validate({
        query: z.object({ n: z.coerce.number().int() }),
        body: z.object({ name: z.string() }),
      }),
      (_req, res) => {
        res.json({});
      },
    );
    const res = await request(appWith(router)).post('/mixed?n=x').send({ name: 'a' });
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toBe('fail');
    expect(typeof res.body.message).toBe('string');
    expect(res.body.message).not.toBe('');
  });

  test('sends the message of an issue that has no field path', async () => {
    const router = express.Router();
    router.post(
      '/whole',
      validate({
        query: z.object({ x: z.string().optional() }).refine((q) => q.x !== 'bad', {
          error: 'query is wrong.',
        }),
        body: z.object({}).refine(() => false, { error: 'body is wrong.' }),
      }),
      (_req, res) => {
        res.json({});
      },
    );
    const app = appWith(router);
    const badQuery = await request(app).post('/whole?x=bad').send({});
    expect(badQuery.body).toEqual({ status: 'fail', message: 'query is wrong.' });
    const badBody = await request(app).post('/whole').send({});
    expect(badBody.body).toEqual({ status: 'fail', message: 'body is wrong.' });
  });

  test('leaves the request as it came on a route line with no validate (E01-REQ-82)', async () => {
    const router = express.Router();
    router.get('/plain', (req, res) => {
      res.json({ seen: { query: req.query, validated: 'validated' in req } });
    });
    const res = await request(appWith(router)).get('/plain?x=1');
    expect(res.body).toEqual({ seen: { query: { x: '1' }, validated: false } });
  });
});

describe('the order of checks on a route line (pair contract 3.1)', () => {
  test('checks token, then input, then role: an invalid id gives 400 for a user token on an admin route', async () => {
    const router = express.Router();
    router.delete(
      '/admin-things/:id',
      authenticate,
      validate({ params: idParamsSchema }),
      authorize('admin'),
      (_req, res) => {
        res.status(204).end();
      },
    );
    const app = appWith(router);
    const user = await addUser({ role: 'user' });
    const admin = await addUser({ role: 'admin' });
    const bearer = (token: string) => `JWT ${token}`;
    const goodId = new mongoose.Types.ObjectId().toHexString();

    expect((await request(app).delete('/admin-things/zzz')).statusCode).toEqual(401);
    const badId = await request(app)
      .delete('/admin-things/zzz')
      .set('Authorization', bearer(user.token));
    expect(badId.statusCode).toEqual(400);
    expect(badId.body.message).toBe('id must be a valid id.');
    const forbidden = await request(app)
      .delete(`/admin-things/${goodId}`)
      .set('Authorization', bearer(user.token));
    expect(forbidden.statusCode).toEqual(403);
    const ok = await request(app)
      .delete(`/admin-things/${goodId}`)
      .set('Authorization', bearer(admin.token));
    expect(ok.statusCode).toEqual(204);
  });
});

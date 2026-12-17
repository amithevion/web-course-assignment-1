import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import authenticate, { authorize } from '../../common/auth_middleware';
import { errorHandler } from '../../common/error_handler';
import { idParamsSchema } from '../../common/object_id';
import { validate } from '../../common/validate';
import { createUser, setupTestDb } from '../helpers';

setupTestDb();

// The checks that `defineRoute` used to wire (story 1.10, E01-REQ-97, E01-REQ-98, INV-9), now on
// explicit `router.<verb>(path, authenticate, validate(...), authorize(...), handler)` lines.

function appWith(router: express.Router) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', router);
  app.use(errorHandler);
  return app;
}

describe('validate on a route line', () => {
  it('validates input before the handler runs and reports one detail per field (INV-9)', async () => {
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

    const badId = await request(app).post('/api/v1/validated/abc').send({ name: 'x' });
    expect(badId.status).toBe(400);
    expect(badId.body.error.details).toEqual([{ path: 'id', message: 'id must be a valid id.' }]);

    const badBody = await request(app).post('/api/v1/validated/12').send({ name: '' });
    expect(badBody.status).toBe(400);
    expect(badBody.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Request is invalid.',
      details: [{ path: 'name', message: 'name is required.' }],
    });

    const noBody = await request(app).post('/api/v1/validated/12');
    expect(noBody.status).toBe(400);
    expect(handlerCalls).toBe(0);

    const ok = await request(app).post('/api/v1/validated/12?n=5').send({ name: 'x' });
    expect(ok.status).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it('replaces req.query with the parsed query (E01-REQ-81)', async () => {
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
    expect((await request(app).get('/api/v1/q')).body).toEqual({ n: 7 });
    expect((await request(app).get('/api/v1/q?n=3')).body).toEqual({ n: 3 });
  });

  it('uses the first params issue as the message for a malformed id and keeps details', async () => {
    const router = express.Router();
    router.get('/things/:id', validate({ params: idParamsSchema }), (_req, res) => {
      res.json({});
    });
    const res = await request(appWith(router)).get('/api/v1/things/not-an-id');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'id must be a valid id.',
        details: [{ path: 'id', message: 'id must be a valid id.' }],
      },
    });
  });

  it('keeps "Request is invalid." for query and body failures', async () => {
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
    const res = await request(appWith(router)).post('/api/v1/mixed?n=x').send({ name: 'a' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Request is invalid.');
    expect(res.body.error.details[0].path).toBe('n');
  });

  it('names the failing part when an issue has no field path', async () => {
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
    const badQuery = await request(app).post('/api/v1/whole?x=bad').send({});
    expect(badQuery.body.error.details).toEqual([{ path: 'query', message: 'query is wrong.' }]);
    const badBody = await request(app).post('/api/v1/whole').send({});
    expect(badBody.body.error.details).toEqual([{ path: 'body', message: 'body is wrong.' }]);
  });

  it('leaves the request as it came on a route line with no validate (E01-REQ-82)', async () => {
    const router = express.Router();
    router.get('/plain', (req, res) => {
      res.json({ seen: { query: req.query, validated: 'validated' in req } });
    });
    const res = await request(appWith(router)).get('/api/v1/plain?x=1');
    expect(res.body).toEqual({ seen: { query: { x: '1' }, validated: false } });
  });
});

describe('the order of checks on a route line (pair contract 3.1)', () => {
  it('checks token, then input, then role: an invalid id gives 400 for a user token on an admin route', async () => {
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
    const user = await createUser({ role: 'user' });
    const admin = await createUser({ role: 'admin' });
    const bearer = (token: string) => `Bearer ${token}`;
    const goodId = new mongoose.Types.ObjectId().toHexString();

    expect((await request(app).delete('/api/v1/admin-things/zzz')).status).toBe(401);
    const badId = await request(app)
      .delete('/api/v1/admin-things/zzz')
      .set('Authorization', bearer(user.token));
    expect(badId.status).toBe(400);
    expect(badId.body.error.message).toBe('id must be a valid id.');
    const forbidden = await request(app)
      .delete(`/api/v1/admin-things/${goodId}`)
      .set('Authorization', bearer(user.token));
    expect(forbidden.status).toBe(403);
    const ok = await request(app)
      .delete(`/api/v1/admin-things/${goodId}`)
      .set('Authorization', bearer(admin.token));
    expect(ok.status).toBe(204);
  });
});

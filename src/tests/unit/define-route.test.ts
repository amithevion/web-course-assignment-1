import express, { Router } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { z } from 'zod';
import { defineRoute } from '../../common/define_route';
import { idParamsSchema } from '../../common/object_id';
import { errorHandler } from '../../common/error_handler';
import { openApiRegistry } from '../../common/openapi_registry';
import { ErrorResponseSchema } from '../../contracts/schemas';
import { createUser, setupTestDb } from '../helpers';

setupTestDb();

interface RouteDef {
  type: string;
  route?: {
    path: string;
    method: string;
    security?: unknown;
    responses: Record<
      string,
      { content?: Record<string, { schema?: unknown; example?: unknown }> }
    >;
  };
}

function registeredRoute(path: string, method: string) {
  return (openApiRegistry.definitions as RouteDef[])
    .filter((d) => d.type === 'route')
    .map((d) => d.route!)
    .find((r) => r.path === path && r.method === method);
}

function appWith(router: Router) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', router);
  app.use(errorHandler);
  return app;
}

describe('defineRoute', () => {
  it('registers OpenAPI-style paths in Express as :params and in the registry as {params}', async () => {
    const router = Router();
    defineRoute(router, {
      method: 'get',
      path: '/x/{id}',
      summary: 'Read an x',
      tags: ['Test'],
      auth: 'public',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'The x.',
          schema: z.object({ id: z.string() }),
          example: { id: 'abc' },
        },
      },
      handler: (req, res) => {
        res.json({ id: req.params.id });
      },
    });

    const res = await request(appWith(router)).get('/api/v1/x/abc');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'abc' });

    const route = registeredRoute('/x/{id}', 'get');
    expect(route).toBeDefined();
    expect(registeredRoute('/x/:id', 'get')).toBeUndefined();
  });

  it('documents the response with its example and adds a 400 for routes with input', () => {
    const router = Router();
    defineRoute(router, {
      method: 'post',
      path: '/things',
      summary: 'Add a thing',
      tags: ['Test'],
      auth: 'public',
      request: { body: z.object({ name: z.string() }) },
      responses: {
        201: {
          description: 'Created.',
          schema: z.object({ name: z.string() }),
          example: { name: 'n' },
        },
      },
      handler: (req, res) => {
        res.status(201).json(req.body);
      },
    });
    const route = registeredRoute('/things', 'post')!;
    expect(route.responses['201']?.content?.['application/json']?.example).toEqual({ name: 'n' });
    const bad = route.responses['400']?.content?.['application/json'];
    expect(bad?.example).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(route.security).toBeUndefined();
    expect(route.responses['401']).toBeUndefined();
  });

  it('marks protected routes with bearer security and adds 401 (and 403 for admin)', () => {
    const router = Router();
    defineRoute(router, {
      method: 'delete',
      path: '/secure/{id}',
      summary: 'Remove a secure thing (admin)',
      tags: ['Test'],
      auth: 'admin',
      request: { params: z.object({ id: z.string() }) },
      responses: { 204: { description: 'Removed.' } },
      handler: (_req, res) => {
        res.status(204).end();
      },
    });
    const route = registeredRoute('/secure/{id}', 'delete')!;
    expect(route.security).toEqual([{ bearerAuth: [] }]);
    expect(route.responses['401']).toBeDefined();
    expect(route.responses['403']).toBeDefined();
    expect(route.responses['204']?.content).toBeUndefined();
  });

  it('lets a route override an automatic error response', () => {
    const router = Router();
    defineRoute(router, {
      method: 'get',
      path: '/custom-401',
      summary: 'Custom 401',
      tags: ['Test'],
      auth: 'user',
      responses: {
        200: { description: 'ok', schema: z.object({}), example: {} },
        401: {
          description: 'Custom.',
          schema: ErrorResponseSchema,
          example: { error: { code: 'UNAUTHORIZED', message: 'Custom message.' } },
        },
      },
      handler: (_req, res) => {
        res.json({});
      },
    });
    const example = registeredRoute('/custom-401', 'get')!.responses['401']?.content?.[
      'application/json'
    ]?.example;
    expect(example).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Custom message.' } });
  });

  it('throws when a response with a body has no example', () => {
    expect(() =>
      defineRoute(Router(), {
        method: 'get',
        path: '/no-example',
        summary: 'No example',
        tags: ['Test'],
        auth: 'public',
        responses: {
          200: { description: 'ok', schema: z.object({}) } as never,
        },
        handler: (_req, res) => {
          res.json({});
        },
      }),
    ).toThrow(/example/i);
  });

  it('validates input before the handler runs and reports one detail per field (INV-9)', async () => {
    let handlerCalls = 0;
    const router = Router();
    defineRoute(router, {
      method: 'post',
      path: '/validated/{id}',
      summary: 'Validated',
      tags: ['Test'],
      auth: 'public',
      request: {
        params: z.object({ id: z.string().regex(/^\d+$/, { error: 'id must be a valid id.' }) }),
        query: z.object({ n: z.coerce.number().int().default(1) }),
        body: z.object({ name: z.string().min(1, { error: 'name is required.' }) }),
      },
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
      handler: (_req, res) => {
        handlerCalls += 1;
        res.json({});
      },
    });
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
    const router = Router();
    defineRoute(router, {
      method: 'get',
      path: '/q',
      summary: 'Query',
      tags: ['Test'],
      auth: 'public',
      request: { query: z.object({ n: z.coerce.number().int().default(7) }) },
      responses: {
        200: { description: 'ok', schema: z.object({ n: z.number() }), example: { n: 7 } },
      },
      handler: (req, res) => {
        res.json({ n: req.query.n });
      },
    });
    const app = appWith(router);
    // The default and the coercion to a number come from the schema, so the handler reads `req.query`.
    expect((await request(app).get('/api/v1/q')).body).toEqual({ n: 7 });
    expect((await request(app).get('/api/v1/q?n=3')).body).toEqual({ n: 3 });
  });
  it('uses the first params issue as the message for a malformed id and keeps details', async () => {
    const router = Router();
    defineRoute(router, {
      method: 'get',
      path: '/things/{id}',
      summary: 'Read a thing',
      tags: ['Test'],
      auth: 'public',
      request: { params: idParamsSchema },
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
      handler: (_req, res) => {
        res.json({});
      },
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
    const router = Router();
    defineRoute(router, {
      method: 'post',
      path: '/mixed',
      summary: 'Mixed',
      tags: ['Test'],
      auth: 'public',
      request: {
        query: z.object({ n: z.coerce.number().int() }),
        body: z.object({ name: z.string() }),
      },
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
      handler: (_req, res) => {
        res.json({});
      },
    });
    const res = await request(appWith(router)).post('/api/v1/mixed?n=x').send({ name: 'a' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Request is invalid.');
    expect(res.body.error.details[0].path).toBe('n');
  });

  it('names the failing part when an issue has no field path', async () => {
    const router = Router();
    defineRoute(router, {
      method: 'post',
      path: '/whole',
      summary: 'Whole',
      tags: ['Test'],
      auth: 'public',
      request: {
        query: z.object({ x: z.string().optional() }).refine((q) => q.x !== 'bad', {
          error: 'query is wrong.',
        }),
        body: z.object({}).refine(() => false, { error: 'body is wrong.' }),
      },
      responses: { 200: { description: 'ok', schema: z.object({}), example: {} } },
      handler: (_req, res) => {
        res.json({});
      },
    });
    const app = appWith(router);
    const badQuery = await request(app).post('/api/v1/whole?x=bad').send({});
    expect(badQuery.body.error.details).toEqual([{ path: 'query', message: 'query is wrong.' }]);
    const badBody = await request(app).post('/api/v1/whole').send({});
    expect(badBody.body.error.details).toEqual([{ path: 'body', message: 'body is wrong.' }]);
  });

  it('leaves the request as it came for a route with no input (E01-REQ-82)', async () => {
    const router = Router();
    defineRoute(router, {
      method: 'get',
      path: '/plain',
      summary: 'Plain',
      tags: ['Test'],
      auth: 'public',
      responses: {
        200: { description: 'ok', schema: z.object({ seen: z.unknown() }), example: { seen: {} } },
      },
      handler: (req, res) => {
        res.json({ seen: { query: req.query, validated: 'validated' in req } });
      },
    });
    const res = await request(appWith(router)).get('/api/v1/plain?x=1');
    expect(res.body).toEqual({ seen: { query: { x: '1' }, validated: false } });
  });

  it('checks token, then input, then role: an invalid id gives 400 for a user token on an admin route', async () => {
    const router = Router();
    defineRoute(router, {
      method: 'delete',
      path: '/admin-things/{id}',
      summary: 'Remove a thing (admin)',
      tags: ['Test'],
      auth: 'admin',
      request: { params: idParamsSchema },
      responses: { 204: { description: 'Removed.' } },
      handler: (_req, res) => {
        res.status(204).end();
      },
    });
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

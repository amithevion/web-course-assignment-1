import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { RequestSchemas, validate } from '../../common/validate';

// The fallback text of `validate`. The normal messages are covered by route_middleware.test.ts.

const generic = { status: 'fail', message: 'Request is invalid.' };

function appWith(schemas: RequestSchemas) {
  const app = express();
  app.get('/x/:id', validate(schemas), (_req, res) => void res.json({ ok: true }));
  return app;
}

describe('validate without a message to show', () => {
  test('a schema whose message is empty answers 400 with the general text', async () => {
    const silent = z.object({}).refine(() => false, { message: '' });
    const res = await request(appWith({ query: silent })).get('/x/1');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual(generic);
  });

  test('params that fail without any issue answer 400 with the general text', async () => {
    const schema = z.object({});
    const noIssues = { success: false, error: new z.ZodError([]) };
    jest.spyOn(schema, 'safeParse').mockReturnValue(noIssues as never);
    const res = await request(appWith({ params: schema })).get('/x/1');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual(generic);
  });
});

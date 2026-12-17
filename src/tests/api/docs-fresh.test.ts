import { Router } from 'express';
import request from 'supertest';
import { z } from 'zod';
import appPromise from '../../app';
import { defineRoute } from '../../common/index';
import { setupTestDb } from '../helpers';

setupTestDb();

// "Fresh document": the document is built when it is requested, so an operation registered after
// the app was built (Half B's movie and admin routes, in the future) appears at once.

describe('GET /api-docs.json after a later registration', () => {
  it('includes an operation registered with defineRoute after the app promise resolved', async () => {
    const app = await appPromise;
    const before = await request(app).get('/api-docs.json');
    expect(before.body.paths['/zz-fresh']).toBeUndefined();

    defineRoute(Router(), {
      method: 'get',
      path: '/zz-fresh',
      summary: 'Registered after the app was built (anyone)',
      tags: ['System'],
      auth: 'public',
      responses: {
        200: {
          description: 'Fine.',
          schema: z.object({ ok: z.boolean() }),
          example: { ok: true },
        },
      },
      handler: (_req, res) => {
        res.json({ ok: true });
      },
    });

    const after = await request(app).get('/api-docs.json');
    expect(after.body.paths['/zz-fresh'].get.summary).toBe(
      'Registered after the app was built (anyone)',
    );
  });
});

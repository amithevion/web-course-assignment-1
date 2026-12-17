import request from 'supertest';
import appPromise from '../../app';
import { compareRoutes, listExpressRoutes, listOpenApiRoutes } from '../../docs/route-parity';
import type { OpenApiDocument } from '../../docs/document-shape';
import { setupTestDb } from '../helpers';

setupTestDb();

const API_PREFIX = '/api/v1';

// E01-REQ-12 (OKR-3, INV-11): every route of the built app, under /api/v1, is in the OpenAPI
// document served at /api-docs.json, and every operation in it has a route. This runs the real
// app and the real HTTP document; the logic itself is unit-tested in src/tests/unit/docs-parity.test.ts.

describe('docs parity over the real app', () => {
  it('has a documented operation for every Express route, and the reverse', async () => {
    const app = await appPromise;
    const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
    const express = listExpressRoutes(app);
    expect(express.length).toBeGreaterThan(10);

    const result = compareRoutes({
      express,
      openapi: listOpenApiRoutes(document),
      serverPrefix: API_PREFIX,
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  it('sees the /health double mount and the docs routes in the app', async () => {
    const express = listExpressRoutes(await appPromise).map((r) => `${r.method} ${r.path}`);
    expect(express).toEqual(
      expect.arrayContaining([
        'GET /health',
        'GET /api/v1/health',
        'GET /api-docs.json',
        'GET /api-docs',
        'POST /api/v1/auth/login',
        'PUT /api/v1/reviews/:id',
      ]),
    );
    expect(express.filter((entry) => entry.startsWith('HEAD'))).toEqual([]);
  });
});

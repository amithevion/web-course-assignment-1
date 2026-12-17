import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { API_PREFIX, createApp } from '../../src/app.js';
import {
  compareRoutes,
  listExpressRoutes,
  listOpenApiRoutes,
} from '../../src/docs/route-parity.js';
import type { OpenApiDocument } from '../../src/docs/document-shape.js';

// E01-REQ-12 (OKR-3, INV-11): every route of the built app, under /api/v1, is in the OpenAPI
// document served at /api-docs.json, and every operation in it has a route. This runs the real
// app and the real HTTP document; the logic itself is unit-tested in tests/unit/docs-parity.test.ts.

describe('docs parity over the real app', () => {
  it('has a documented operation for every Express route, and the reverse', async () => {
    const app = createApp();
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

  it('sees the /health double mount and the docs routes in the app', () => {
    const express = listExpressRoutes(createApp()).map((r) => `${r.method} ${r.path}`);
    expect(express).toEqual(
      expect.arrayContaining([
        'GET /health',
        'GET /api/v1/health',
        'GET /api-docs.json',
        'GET /api-docs',
        'POST /api/v1/auth/login',
        'PATCH /api/v1/reviews/:id',
      ]),
    );
    expect(express.filter((entry) => entry.startsWith('HEAD'))).toEqual([]);
  });
});

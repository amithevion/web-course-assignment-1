import type { Express } from 'express';
import request from 'supertest';
import appPromise from '../../app';
import { openApiRegistry } from '../../common/index';
import { compareRoutes, listExpressRoutes, listOpenApiRoutes } from '../../docs/route-parity';
import type { OpenApiDocument } from '../../docs/document-shape';
import { setupTestDb } from '../helpers';

// E01-REQ-12: the check really fails on the real app when the two sides drift. Each case changes
// the app or the registry (both are shared inside this file, so a case removes what it added).

setupTestDb();

async function check(app: Express) {
  const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
  return compareRoutes({
    express: listExpressRoutes(app),
    openapi: listOpenApiRoutes(document),
  });
}

describe('docs parity catches drift on the real app', () => {
  it('reports an Express route added without registerDoc', async () => {
    const app = await appPromise;
    app.get('/sneaky/:id', (_req, res) => {
      res.json({});
    });
    try {
      const result = await check(app);
      expect(result.undocumented).toEqual(['GET /sneaky/{id}']);
      expect(result.unrouted).toEqual([]);
    } finally {
      app.router.stack.pop();
    }
  });

  it('reports an operation registered without an Express route', async () => {
    openApiRegistry.registerPath({
      method: 'get',
      path: '/ghost',
      tags: ['System'],
      responses: { 200: { description: 'Nothing serves this.' } },
    });
    const result = await check(await appPromise);
    expect(result.unrouted).toEqual(['GET /ghost']);
    expect(result.undocumented).toEqual([]);
  });
});

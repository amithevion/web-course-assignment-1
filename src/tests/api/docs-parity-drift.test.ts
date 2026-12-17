import request from 'supertest';
import { API_PREFIX, createApp } from '../../app';
import { openApiRegistry } from '../../common/index';
import { compareRoutes, listExpressRoutes, listOpenApiRoutes } from '../../docs/route-parity';
import type { OpenApiDocument } from '../../docs/document-shape';

// E01-REQ-12: the check really fails on the real app when the two sides drift. Each case changes
// the app or the registry (the registry is shared inside this file, so the cases run in order).

async function check(app: ReturnType<typeof createApp>) {
  const document = (await request(app).get('/api-docs.json')).body as OpenApiDocument;
  return compareRoutes({
    express: listExpressRoutes(app),
    openapi: listOpenApiRoutes(document),
    serverPrefix: API_PREFIX,
  });
}

describe('docs parity catches drift on the real app', () => {
  it('reports an Express route added without defineRoute', async () => {
    const app = createApp();
    app.get(`${API_PREFIX}/sneaky/:id`, (_req, res) => {
      res.json({});
    });
    const result = await check(app);
    expect(result.undocumented).toEqual(['GET /sneaky/{id}']);
    expect(result.unrouted).toEqual([]);
  });

  it('reports a root route that has no /api/v1 twin', async () => {
    const app = createApp();
    app.get('/ping', (_req, res) => {
      res.json({});
    });
    expect((await check(app)).undocumented).toEqual(['GET /ping (outside /api/v1)']);
  });

  it('reports an operation registered without an Express route', async () => {
    openApiRegistry.registerPath({
      method: 'get',
      path: '/ghost',
      tags: ['System'],
      responses: { 200: { description: 'Nothing serves this.' } },
    });
    const result = await check(createApp());
    expect(result.unrouted).toEqual(['GET /ghost']);
    expect(result.undocumented).toEqual([]);
  });
});

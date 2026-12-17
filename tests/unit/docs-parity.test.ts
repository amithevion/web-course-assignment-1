import { describe, expect, it } from 'vitest';
import { compareRoutes, listOpenApiRoutes } from '../../src/docs/route-parity.js';

// INV-11, E01-REQ-12. The pure part of the docs-parity check: Express routes on one side, OpenAPI
// operations on the other. The API-level check over the real app is tests/api/docs-parity.test.ts.

const PREFIX = '/api/v1';

describe('compareRoutes', () => {
  it('passes when every Express route has an operation and the reverse', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [
        { method: 'POST', path: '/api/v1/auth/login' },
        { method: 'GET', path: '/api/v1/reviews/:id' },
      ],
      openapi: [
        { method: 'post', path: '/auth/login' },
        { method: 'get', path: '/reviews/{id}' },
      ],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  it('reports an Express route that has no operation (E01-REQ-12)', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [
        { method: 'GET', path: '/api/v1/users/me' },
        { method: 'DELETE', path: '/api/v1/secret/:id' },
      ],
      openapi: [{ method: 'get', path: '/users/me' }],
    });
    expect(result.undocumented).toEqual(['DELETE /secret/{id}']);
    expect(result.unrouted).toEqual([]);
  });

  it('tells a method apart: a GET operation does not document a POST route', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [{ method: 'POST', path: '/api/v1/movies' }],
      openapi: [{ method: 'get', path: '/movies' }],
    });
    expect(result).toEqual({ undocumented: ['POST /movies'], unrouted: ['GET /movies'] });
  });

  it('reports an operation that has no Express route (parity reverse)', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [{ method: 'GET', path: '/api/v1/users/me' }],
      openapi: [
        { method: 'get', path: '/users/me' },
        { method: 'patch', path: '/movies/{id}' },
      ],
    });
    expect(result.unrouted).toEqual(['PATCH /movies/{id}']);
    expect(result.undocumented).toEqual([]);
  });

  it('turns every :param into {param}', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [{ method: 'GET', path: '/api/v1/movies/:movieId/reviews/:reviewId' }],
      openapi: [{ method: 'get', path: '/movies/{movieId}/reviews/{reviewId}' }],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  it('accepts the /health double mount: root and /api/v1 are one operation', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [
        { method: 'GET', path: '/health' },
        { method: 'GET', path: '/api/v1/health' },
      ],
      openapi: [{ method: 'get', path: '/health' }],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  it('reports a root route that has no /api/v1 twin, even when a path of that name is documented', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [{ method: 'POST', path: '/auth/login' }],
      openapi: [{ method: 'post', path: '/auth/login' }],
    });
    expect(result.undocumented).toEqual(['POST /auth/login (outside /api/v1)']);
  });

  it('ignores the docs routes', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [
        { method: 'GET', path: '/api-docs' },
        { method: 'GET', path: '/api-docs/' },
        { method: 'GET', path: '/api-docs.json' },
        { method: 'GET', path: '/api-docs/swagger-ui.css' },
      ],
      openapi: [],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  it('does not ignore a route that only starts like the docs path', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [{ method: 'GET', path: '/api-docsx' }],
      openapi: [],
    });
    expect(result.undocumented).toEqual(['GET /api-docsx (outside /api/v1)']);
  });

  it('does not strip a prefix that is only a path prefix by name', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [{ method: 'GET', path: '/api/v10/users/me' }],
      openapi: [{ method: 'get', path: '/users/me' }],
    });
    expect(result.undocumented).toEqual(['GET /api/v10/users/me (outside /api/v1)']);
    expect(result.unrouted).toEqual(['GET /users/me']);
  });

  it('lists each problem once, sorted', () => {
    const result = compareRoutes({
      serverPrefix: PREFIX,
      express: [
        { method: 'GET', path: '/api/v1/b' },
        { method: 'GET', path: '/api/v1/b' },
        { method: 'GET', path: '/api/v1/a' },
      ],
      openapi: [],
    });
    expect(result.undocumented).toEqual(['GET /a', 'GET /b']);
  });
});

describe('listOpenApiRoutes', () => {
  it('lists every HTTP operation of a document and skips non-method keys', () => {
    const routes = listOpenApiRoutes({
      openapi: '3.0.3',
      info: { title: 't', version: 'v1' },
      paths: {
        '/reviews/{id}': {
          parameters: [],
          get: { responses: {} },
          patch: { responses: {} },
        },
        '/health': { get: { responses: {} } },
      },
    });
    expect(routes).toEqual([
      { method: 'GET', path: '/reviews/{id}' },
      { method: 'PATCH', path: '/reviews/{id}' },
      { method: 'GET', path: '/health' },
    ]);
  });

  it('returns nothing for a document without paths', () => {
    expect(listOpenApiRoutes({ openapi: '3.0.3', info: { title: 't', version: 'v1' } })).toEqual(
      [],
    );
  });
});

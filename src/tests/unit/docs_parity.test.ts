import express, { Router } from 'express';
import { compareRoutes, listExpressRoutes, listOpenApiRoutes } from '../../docs/route-parity';

// INV-11, E01-REQ-12. The pure part of the docs-parity check: Express routes on one side, OpenAPI
// operations on the other. The API-level check over the real app is src/tests/docs.test.ts.

// Since story 1.11 the API has no prefix and the document's server URL is `/`, so Express paths
// and document paths are the same apart from `:id` against `{id}`. The tests of the old
// `/api/v1` prefix, the `/health` root twin and "outside the prefix" go with checklist rows A6, R11.

describe('compareRoutes', () => {
  test('passes when every Express route has an operation and the reverse', () => {
    const result = compareRoutes({
      express: [
        { method: 'POST', path: '/auth/login' },
        { method: 'GET', path: '/reviews/:id' },
      ],
      openapi: [
        { method: 'post', path: '/auth/login' },
        { method: 'get', path: '/reviews/{id}' },
      ],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  test('reports an Express route that has no operation (E01-REQ-12)', () => {
    const result = compareRoutes({
      express: [
        { method: 'GET', path: '/users/me' },
        { method: 'DELETE', path: '/secret/:id' },
      ],
      openapi: [{ method: 'get', path: '/users/me' }],
    });
    expect(result.undocumented).toEqual(['DELETE /secret/{id}']);
    expect(result.unrouted).toEqual([]);
  });

  test('tells a method apart: a GET operation does not document a POST route', () => {
    const result = compareRoutes({
      express: [{ method: 'POST', path: '/movies' }],
      openapi: [{ method: 'get', path: '/movies' }],
    });
    expect(result).toEqual({ undocumented: ['POST /movies'], unrouted: ['GET /movies'] });
  });

  test('reports an operation that has no Express route (parity reverse)', () => {
    const result = compareRoutes({
      express: [{ method: 'GET', path: '/users/me' }],
      openapi: [
        { method: 'get', path: '/users/me' },
        { method: 'put', path: '/movies/{id}' },
      ],
    });
    expect(result.unrouted).toEqual(['PUT /movies/{id}']);
    expect(result.undocumented).toEqual([]);
  });

  test('turns every :param into {param}', () => {
    const result = compareRoutes({
      express: [{ method: 'GET', path: '/movies/:movieId/reviews/:reviewId' }],
      openapi: [{ method: 'get', path: '/movies/{movieId}/reviews/{reviewId}' }],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  test('matches the root route GET /', () => {
    const result = compareRoutes({
      express: [{ method: 'GET', path: '/' }],
      openapi: [{ method: 'get', path: '/' }],
    });
    expect(result).toEqual({ undocumented: [], unrouted: [] });
  });

  test('does not accept a path under another prefix: /api/v1/users/me is not /users/me', () => {
    const result = compareRoutes({
      express: [{ method: 'GET', path: '/api/v1/users/me' }],
      openapi: [{ method: 'get', path: '/users/me' }],
    });
    expect(result.undocumented).toEqual(['GET /api/v1/users/me']);
    expect(result.unrouted).toEqual(['GET /users/me']);
  });

  test('ignores the docs routes', () => {
    const result = compareRoutes({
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

  test('does not ignore a route that only starts like the docs path', () => {
    const result = compareRoutes({
      express: [{ method: 'GET', path: '/api-docsx' }],
      openapi: [],
    });
    expect(result.undocumented).toEqual(['GET /api-docsx']);
  });

  test('lists each problem once, sorted', () => {
    const result = compareRoutes({
      express: [
        { method: 'GET', path: '/b' },
        { method: 'GET', path: '/b' },
        { method: 'GET', path: '/a' },
      ],
      openapi: [],
    });
    expect(result.undocumented).toEqual(['GET /a', 'GET /b']);
  });
});

describe('listOpenApiRoutes', () => {
  test('lists every HTTP operation of a document and skips non-method keys', () => {
    const routes = listOpenApiRoutes({
      openapi: '3.0.3',
      info: { title: 't', version: 'v1' },
      paths: {
        '/reviews/{id}': {
          parameters: [],
          get: { responses: {} },
          put: { responses: {} },
        },
        '/health': { get: { responses: {} } },
      },
    });
    expect(routes).toEqual([
      { method: 'GET', path: '/reviews/{id}' },
      { method: 'PUT', path: '/reviews/{id}' },
      { method: 'GET', path: '/health' },
    ]);
  });

  test('returns nothing for a document without paths', () => {
    expect(listOpenApiRoutes({ openapi: '3.0.3', info: { title: 't', version: 'v1' } })).toEqual(
      [],
    );
  });
});

describe('listExpressRoutes', () => {
  test('lists a nested router with a path param in the mount path, joined and without HEAD', () => {
    const reviews = Router();
    reviews.get('/', (_req, res) => void res.end());
    reviews.post('/', (_req, res) => void res.end());
    reviews.get('/:reviewId', (_req, res) => void res.end());
    const movies = Router();
    movies.use('/:movieId/reviews', reviews);
    movies.delete('/:movieId', (_req, res) => void res.end());
    const app = express();
    app.get('/health', (_req, res) => void res.end());
    app.use('/api/v1', movies);
    app.use(
      '/api/v2/',
      Router().get('/ping', (_req, res) => void res.end()),
    );

    const routes = listExpressRoutes(app).map(({ method, path }) => `${method} ${path}`);
    expect(routes.sort()).toEqual(
      [
        'GET /health',
        'DELETE /api/v1/:movieId',
        'GET /api/v1/:movieId/reviews',
        'POST /api/v1/:movieId/reviews',
        'GET /api/v1/:movieId/reviews/:reviewId',
        'GET /api/v2/ping',
      ].sort(),
    );
  });

  test('lists a sub-router mounted at a path with a param', () => {
    const sub = Router();
    sub.get('/', (_req, res) => void res.end());
    sub.put('/role', (_req, res) => void res.end());
    const app = express();
    app.use('/movies/:movieId', sub);
    const routes = listExpressRoutes(app).map(({ method, path }) => `${method} ${path}`);
    expect(routes.sort()).toEqual(['GET /movies/:movieId', 'PUT /movies/:movieId/role']);
  });

  test('refuses an app whose router cannot list routes, and says what to update', () => {
    expect(() => listExpressRoutes({} as express.Express)).toThrow(
      /Docs parity needs Router#listRoutes\(\)/,
    );
  });

  test('refuses a route whose path is not a string', () => {
    const app = { router: { listRoutes: () => [{ path: /^\/regex$/, methods: ['GET'] }] } };
    expect(() => listExpressRoutes(app as unknown as express.Express)).toThrow(
      'Docs parity cannot read a route path of type object.',
    );
  });
});

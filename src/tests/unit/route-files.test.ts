import express from 'express';
import type { Router } from 'express';
import request from 'supertest';
import authenticate from '../../common/auth_middleware';
import { openApiRegistry } from '../../common/openapi_registry';
import authRoute from '../../routes/auth_route';
import healthRoute from '../../routes/health_route';
import indexRouter from '../../routes/index';
import movieRoute from '../../routes/movie_route';
import reviewRoute from '../../routes/review_route';
import userRoute from '../../routes/user_route';

// Story 1.10: the route files hold the Express lines and the documentation is registered beside
// them with `registerDoc`. Nothing ties the two together except these tests, so they walk the
// routers and the registry and compare them (E01-REQ-102, E01-REQ-103, INV-2, INV-11).

interface Layer {
  route?: { path: string; methods: Record<string, boolean>; stack: { handle: unknown }[] };
}

interface Operation {
  method: string;
  path: string;
  security: boolean;
}

/** One entry per route line of a router: `GET /users/me`, with the handlers it runs. */
function routeLines(router: Router) {
  return (router.stack as unknown as Layer[]).flatMap((layer) => {
    if (!layer.route) return [];
    const { path, methods, stack } = layer.route;
    return Object.keys(methods).map((method) => ({
      key: `${method.toUpperCase()} ${path.replace(/:(\w+)/g, '{$1}')}`,
      handlers: stack.map((entry) => entry.handle),
    }));
  });
}

function documentedOperations(): Operation[] {
  return (
    openApiRegistry.definitions as {
      type: string;
      route?: { method: string; path: string; security?: unknown };
    }[]
  )
    .filter((definition) => definition.type === 'route')
    .map(({ route }) => ({
      method: route!.method,
      path: route!.path,
      security: Boolean(route!.security),
    }));
}

const routers: [string, Router][] = [
  ['auth_route', authRoute],
  ['health_route', healthRoute],
  ['review_route', reviewRoute],
  ['user_route', userRoute],
];

describe('every route line has an operation and every operation a route line (E01-REQ-102)', () => {
  const lines = routers.flatMap(([, router]) => routeLines(router));
  const operations = documentedOperations().map(
    ({ method, path }) => `${method.toUpperCase()} ${path}`,
  );

  it('finds the route lines and the operations', () => {
    expect(lines.length).toBeGreaterThanOrEqual(12);
    expect(operations.length).toBe(lines.length);
  });

  it.each(routers)('%s: each route line is documented', (_name, router) => {
    for (const { key } of routeLines(router)) expect(operations).toContain(key);
  });

  it('documents no operation that has no route line', () => {
    expect([...operations].sort()).toEqual(lines.map(({ key }) => key).sort());
  });
});

describe('bearer security is documented exactly when the route line holds authenticate (E01-REQ-103, INV-2)', () => {
  const operations = documentedOperations();

  it.each(routers)('%s', (_name, router) => {
    for (const { key, handlers } of routeLines(router)) {
      const operation = operations.find(
        ({ method, path }) => `${method.toUpperCase()} ${path}` === key,
      );
      expect(`${key}: ${operation?.security}`).toBe(`${key}: ${handlers.includes(authenticate)}`);
    }
  });

  it('puts authenticate before the validation and the handler on each protected route', () => {
    const protectedLines = routers
      .flatMap(([, router]) => routeLines(router))
      .filter(({ handlers }) => handlers.includes(authenticate));
    expect(protectedLines.length).toBeGreaterThan(0);
    for (const { key, handlers } of protectedLines) {
      expect(`${key}: ${handlers.indexOf(authenticate)}`).toBe(`${key}: 0`);
    }
  });
});

describe('the movie router is empty (E01-REQ-106)', () => {
  it('has no route for Half B yet', () => {
    expect(routeLines(movieRoute)).toEqual([]);
  });
});

describe('the index router (E01-REQ-107)', () => {
  it('answers GET / with the API name through res.send', async () => {
    const app = express();
    app.use('/', indexRouter);
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toBe('Movie Reviews API');
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  it('defines only GET /', () => {
    expect(routeLines(indexRouter).map(({ key }) => key)).toEqual(['GET /']);
  });
});

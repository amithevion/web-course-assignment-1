import express from 'express';
import type { Router } from 'express';
import request from 'supertest';
import authenticate from '../../common/auth_middleware';
import * as authModule from '../../common/auth_middleware';
import { openApiRegistry } from '../../common/openapi_registry';
import * as registerDocModule from '../../common/register_doc';
import type { DocOptions } from '../../common/register_doc';
import * as validateModule from '../../common/validate';
import type { RequestSchemas } from '../../common/validate';
import authRoute from '../../routes/auth_route';
import healthRoute from '../../routes/health_route';
import indexRouter from '../../routes/index';
import movieRoute from '../../routes/movie_route';
import reviewRoute from '../../routes/review_route';
import userRoute from '../../routes/user_route';
import { disagreements } from '../helpers/route_agreement';
import type { DocFacts, RouteLineFacts } from '../helpers/route_agreement';

// The route files are loaded with `registerDoc`, `validate` and `authorize` wrapped, so that the
// tests can read what each route line and each doc call received. The wrappers call the real
// functions and change nothing. (State lives on the mocked modules because jest hoists these
// factories above this file's own declarations.)
jest.mock('../../common/register_doc', () => {
  const actual = jest.requireActual('../../common/register_doc');
  const recordedDocs: unknown[] = [];
  return {
    ...actual,
    recordedDocs,
    registerDoc: (options: unknown) => {
      recordedDocs.push(options);
      return actual.registerDoc(options);
    },
  };
});
jest.mock('../../common/validate', () => {
  const actual = jest.requireActual('../../common/validate');
  const recordedValidations = new WeakMap<object, unknown>();
  return {
    ...actual,
    recordedValidations,
    validate: (schemas: unknown) => {
      const handler = actual.validate(schemas);
      recordedValidations.set(handler, schemas);
      return handler;
    },
  };
});
jest.mock('../../common/auth_middleware', () => {
  const actual = jest.requireActual('../../common/auth_middleware');
  const recordedRoles = new WeakMap<object, unknown>();
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    recordedRoles,
    authorize: (...roles: unknown[]) => {
      const handler = actual.authorize(...roles);
      recordedRoles.set(handler, roles);
      return handler;
    },
  };
});

const recordedDocs = (registerDocModule as unknown as { recordedDocs: DocOptions[] }).recordedDocs;
const recordedValidations = (
  validateModule as unknown as { recordedValidations: WeakMap<object, RequestSchemas> }
).recordedValidations;
const recordedRoles = (authModule as unknown as { recordedRoles: WeakMap<object, string[]> })
  .recordedRoles;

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

/** What the route line holds that the docs must agree with (`authenticate`, `authorize`, `validate`). */
function factsOf(key: string, handlers: unknown[]): RouteLineFacts {
  const functions = handlers.filter((handler): handler is object => typeof handler === 'function');
  const roles = functions
    .map((handler) => recordedRoles.get(handler))
    .filter(Boolean) as string[][];
  const validation = functions.map((handler) => recordedValidations.get(handler)).find(Boolean);
  return {
    key,
    authenticate: handlers.includes(authenticate),
    adminOnly: roles.some((list) => list.length === 1 && list[0] === 'admin'),
    validated: validation,
  };
}

function docFacts(options: DocOptions): DocFacts {
  return {
    key: `${options.method.toUpperCase()} ${options.path}`,
    auth: options.auth,
    request: options.request,
  };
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
  ['movie_route', movieRoute],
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

describe('each route line agrees with the registerDoc call beside it (E01-REQ-102, E01-REQ-103, INV-2)', () => {
  it('sees one registerDoc call per route line', () => {
    const lines = routers.flatMap(([, router]) => routeLines(router));
    expect(recordedDocs.length).toBe(lines.length);
    expect(lines.length).toBeGreaterThanOrEqual(12);
  });

  it.each(routers)(
    '%s: auth admin exactly when authorize("admin") is on the line, and the validate schemas are the registered ones',
    (_name, router) => {
      for (const { key, handlers } of routeLines(router)) {
        const doc = recordedDocs.map(docFacts).find((candidate) => candidate.key === key);
        expect(doc).toBeDefined();
        expect(disagreements(factsOf(key, handlers), doc!)).toEqual([]);
      }
    },
  );
});

describe('the comparison itself fails on each kind of disagreement', () => {
  const schema = {};
  const other = {};
  const line = (facts: Partial<RouteLineFacts> = {}): RouteLineFacts => ({
    key: 'DELETE /x/{id}',
    authenticate: true,
    adminOnly: true,
    validated: { params: schema },
    ...facts,
  });
  const doc = (facts: Partial<DocFacts> = {}): DocFacts => ({
    key: 'DELETE /x/{id}',
    auth: 'admin',
    request: { params: schema },
    ...facts,
  });

  it('accepts a route line and a doc that agree', () => {
    expect(disagreements(line(), doc())).toEqual([]);
    expect(
      disagreements(
        line({ authenticate: false, adminOnly: false, validated: undefined }),
        doc({ auth: 'public', request: undefined }),
      ),
    ).toEqual([]);
  });

  it("fails when the doc says auth 'admin' and the line has no authorize('admin')", () => {
    expect(disagreements(line({ adminOnly: false }), doc())).toEqual([
      "DELETE /x/{id}: the doc says auth 'admin' but the route line has no authorize('admin')",
    ]);
  });

  it("fails when the line has authorize('admin') and the doc says another auth", () => {
    expect(disagreements(line(), doc({ auth: 'user' }))).toEqual([
      "DELETE /x/{id}: the route line has authorize('admin') but the doc says auth 'user'",
    ]);
  });

  it('fails when authenticate and the bearer security disagree, both ways', () => {
    expect(disagreements(line({ adminOnly: false }), doc({ auth: 'public' }))).toEqual([
      "DELETE /x/{id}: the route line has authenticate but the doc says auth 'public'",
    ]);
    expect(
      disagreements(line({ authenticate: false, adminOnly: false }), doc({ auth: 'user' })),
    ).toEqual(["DELETE /x/{id}: the doc says auth 'user' but the route line has no authenticate"]);
  });

  it('fails when a schema is a different object or is on only one side', () => {
    expect(disagreements(line(), doc({ request: { params: other } }))).toEqual([
      'DELETE /x/{id}: the params schema in validate(...) is not the object passed to registerDoc',
    ]);
    expect(disagreements(line(), doc({ request: undefined }))).toEqual([
      'DELETE /x/{id}: the params schema is on only one of validate(...) and registerDoc',
    ]);
    expect(disagreements(line({ validated: undefined }), doc())).toEqual([
      'DELETE /x/{id}: the params schema is on only one of validate(...) and registerDoc',
    ]);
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

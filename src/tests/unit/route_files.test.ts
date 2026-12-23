import express from 'express';
import { Router } from 'express';
import request from 'supertest';
import authenticate from '../../common/auth_middleware';
import * as authModule from '../../common/auth_middleware';
import { openApiRegistry } from '../../common/openapi_registry';
import * as registerDocModule from '../../common/register_doc';
import { AuthMode, DocOptions } from '../../common/register_doc';
import * as validateModule from '../../common/validate';
import { RequestSchemas } from '../../common/validate';
import authRoute from '../../routes/auth_route';
import healthRoute from '../../routes/health_route';
import indexRouter from '../../routes/index';
import movieRoute from '../../routes/movie_route';
import reviewRoute from '../../routes/review_route';
import userRoute from '../../routes/user_route';

interface ValidatedParts {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

interface RouteLineFacts {
  key: string;
  authenticate: boolean;
  adminOnly: boolean;
  validated?: ValidatedParts;
}

interface DocFacts {
  key: string;
  auth: AuthMode;
  request?: ValidatedParts;
}

const PARTS = ['params', 'query', 'body'] as const;

function disagreements(line: RouteLineFacts, doc: DocFacts): string[] {
  const found: string[] = [];
  const key = line.key;
  if ((doc.auth === 'admin') !== line.adminOnly) {
    found.push(
      doc.auth === 'admin'
        ? `${key}: the doc says auth 'admin' but the route line has no authorize('admin')`
        : `${key}: the route line has authorize('admin') but the doc says auth '${doc.auth}'`,
    );
  }
  if ((doc.auth === 'user' || doc.auth === 'admin') !== line.authenticate) {
    found.push(
      line.authenticate
        ? `${key}: the route line has authenticate but the doc says auth '${doc.auth}'`
        : `${key}: the doc says auth '${doc.auth}' but the route line has no authenticate`,
    );
  }
  for (const part of PARTS) {
    const inLine = line.validated?.[part];
    const inDoc = doc.request?.[part];
    if (inLine !== inDoc) {
      found.push(
        inLine === undefined || inDoc === undefined
          ? `${key}: the ${part} schema is on only one of validate(...) and registerDoc`
          : `${key}: the ${part} schema in validate(...) is not the object passed to registerDoc`,
      );
    }
  }
  return found;
}

// The wrappers only record calls. State lives on the mocks because jest hoists them.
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

interface Layer {
  route?: { path: string; methods: Record<string, boolean>; stack: { handle: unknown }[] };
}

interface Operation {
  method: string;
  path: string;
  security: boolean;
  scheme?: string;
}

const fullPath = (mount: string, path: string) =>
  mount === '/' ? path : mount + (path === '/' ? '' : path);

function routeLines(router: Router, mount = '/') {
  return (router.stack as unknown as Layer[]).flatMap((layer) => {
    if (!layer.route) return [];
    const { path, methods, stack } = layer.route;
    return Object.keys(methods).map((method) => ({
      key: `${method.toUpperCase()} ${fullPath(mount, path).replace(/:(\w+)/g, '{$1}')}`,
      handlers: stack.map((entry) => entry.handle),
    }));
  });
}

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
      route?: { method: string; path: string; security?: Record<string, unknown>[] };
    }[]
  )
    .filter((definition) => definition.type === 'route')
    .map(({ route }) => ({
      method: route!.method,
      path: route!.path,
      security: Boolean(route!.security),
      scheme: route!.security ? Object.keys(route!.security[0]!)[0] : undefined,
    }));
}

const routers: [string, Router, string][] = [
  ['index', indexRouter, '/'],
  ['auth_route', authRoute, '/auth'],
  ['health_route', healthRoute, '/'],
  ['movie_route', movieRoute, '/movies'],
  ['review_route', reviewRoute, '/reviews'],
  ['user_route', userRoute, '/users'],
];

describe('every route line has an operation and every operation a route line (E01-REQ-102)', () => {
  const lines = routers.flatMap(([, router, mount]) => routeLines(router, mount));
  const operations = documentedOperations().map(
    ({ method, path }) => `${method.toUpperCase()} ${path}`,
  );

  test('finds the route lines and the operations', () => {
    expect(lines.length).toBeGreaterThanOrEqual(12);
    expect(operations.length).toBe(lines.length);
  });

  test.each(routers)('%s: each route line is documented', (_name, router, mount) => {
    for (const { key } of routeLines(router, mount)) expect(operations).toContain(key);
  });

  test('documents no operation that has no route line', () => {
    expect([...operations].sort()).toEqual(lines.map(({ key }) => key).sort());
  });
});

describe('bearerAuth security is documented for authenticate lines, refreshBearerAuth for the refresh routes (E01-REQ-103, INV-2)', () => {
  const operations = documentedOperations();

  test.each(routers)('%s', (_name, router, mount) => {
    for (const { key, handlers } of routeLines(router, mount)) {
      const operation = operations.find(
        ({ method, path }) => `${method.toUpperCase()} ${path}` === key,
      );
      const secured = handlers.includes(authenticate);
      const refreshRoute = key === 'POST /auth/logout' || key === 'POST /auth/refreshToken';
      expect(`${key}: ${operation?.security}`).toBe(`${key}: ${secured || refreshRoute}`);
      expect(`${key}: ${operation?.scheme}`).toBe(
        `${key}: ${refreshRoute ? 'refreshBearerAuth' : secured ? 'bearerAuth' : undefined}`,
      );
    }
  });

  test('puts authenticate before the validation and the handler on each protected route', () => {
    const protectedLines = routers
      .flatMap(([, router, mount]) => routeLines(router, mount))
      .filter(({ handlers }) => handlers.includes(authenticate));
    expect(protectedLines.length).toBeGreaterThan(0);
    for (const { key, handlers } of protectedLines) {
      expect(`${key}: ${handlers.indexOf(authenticate)}`).toBe(`${key}: 0`);
    }
  });
});

describe('each route line agrees with the registerDoc call beside it (E01-REQ-102, E01-REQ-103, INV-2)', () => {
  test('sees one registerDoc call per route line', () => {
    const lines = routers.flatMap(([, router, mount]) => routeLines(router, mount));
    expect(recordedDocs.length).toBe(lines.length);
    expect(lines.length).toBeGreaterThanOrEqual(12);
  });

  test.each(routers)(
    '%s: auth admin exactly when authorize("admin") is on the line, and the validate schemas are the registered ones',
    (_name, router, mount) => {
      for (const { key, handlers } of routeLines(router, mount)) {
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

  test('accepts a route line and a doc that agree', () => {
    expect(disagreements(line(), doc())).toEqual([]);
    expect(
      disagreements(
        line({ authenticate: false, adminOnly: false, validated: undefined }),
        doc({ auth: 'public', request: undefined }),
      ),
    ).toEqual([]);
  });

  test("fails when the doc says auth 'admin' and the line has no authorize('admin')", () => {
    expect(disagreements(line({ adminOnly: false }), doc())).toEqual([
      "DELETE /x/{id}: the doc says auth 'admin' but the route line has no authorize('admin')",
    ]);
  });

  test("fails when the line has authorize('admin') and the doc says another auth", () => {
    expect(disagreements(line(), doc({ auth: 'user' }))).toEqual([
      "DELETE /x/{id}: the route line has authorize('admin') but the doc says auth 'user'",
    ]);
  });

  test('fails when authenticate and the bearer security disagree, both ways', () => {
    expect(disagreements(line({ adminOnly: false }), doc({ auth: 'public' }))).toEqual([
      "DELETE /x/{id}: the route line has authenticate but the doc says auth 'public'",
    ]);
    expect(
      disagreements(line({ authenticate: false, adminOnly: false }), doc({ auth: 'user' })),
    ).toEqual(["DELETE /x/{id}: the doc says auth 'user' but the route line has no authenticate"]);
  });

  test('fails when a schema is a different object or is on only one side', () => {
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

describe('factsOf reads what a route line holds (E01-REQ-155)', () => {
  const handler = (_req: express.Request, res: express.Response) => void res.end();
  const factsFor = (...middleware: express.RequestHandler[]) => {
    const router = express.Router();
    router.delete('/things/:id', ...middleware, handler);
    const [line] = routeLines(router);
    return factsOf(line!.key, line!.handlers);
  };

  test("sees authorize('admin') on the line as adminOnly, with authenticate before it", () => {
    const facts = factsFor(authenticate, authModule.authorize('admin'));
    expect(facts).toMatchObject({
      key: 'DELETE /things/{id}',
      authenticate: true,
      adminOnly: true,
    });
  });

  test("does not call authorize('admin', 'user') or a line without authorize admin-only", () => {
    expect(factsFor(authenticate, authModule.authorize('admin', 'user')).adminOnly).toBe(false);
    expect(factsFor(authenticate).adminOnly).toBe(false);
    expect(factsFor().authenticate).toBe(false);
  });

  test('hands the validate schemas of the line to the comparison', () => {
    const schemas = { params: {} };
    const facts = factsFor(authenticate, validateModule.validate(schemas as never));
    expect(facts.validated).toBe(schemas);
  });

  test("a doc with auth 'refresh' agrees with a line that has no authenticate", () => {
    const facts = factsFor();
    expect(disagreements(facts, { key: facts.key, auth: 'refresh' })).toEqual([]);
    expect(
      disagreements({ ...facts, authenticate: true }, { key: facts.key, auth: 'refresh' }),
    ).toEqual([
      "DELETE /things/{id}: the route line has authenticate but the doc says auth 'refresh'",
    ]);
  });
});

describe('the movie router (E01-REQ-106, filled in by Half B)', () => {
  test('has the five movie routes', () => {
    expect(routeLines(movieRoute, '/movies').map(({ key }) => key)).toEqual([
      'GET /movies',
      'POST /movies',
      'GET /movies/{id}',
      'PUT /movies/{id}',
      'DELETE /movies/{id}',
    ]);
  });
});

describe('the index router (E01-REQ-107)', () => {
  test('answers GET / with the API name through res.send', async () => {
    const app = express();
    app.use('/', indexRouter);
    const res = await request(app).get('/');
    expect(res.statusCode).toEqual(200);
    expect(res.text).toBe('Movie Reviews API');
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('defines only GET /', () => {
    expect(routeLines(indexRouter).map(({ key }) => key)).toEqual(['GET /']);
  });

  test('is documented as the same text, as text/html (what res.send of a string answers)', () => {
    const route = (
      openApiRegistry.definitions as {
        type: string;
        route?: { method: string; path: string; responses: Record<string, { content?: object }> };
      }[]
    ).find((d) => d.type === 'route' && d.route?.path === '/' && d.route.method === 'get')?.route;
    expect(route?.responses['200']?.content).toEqual({
      'text/html': { schema: { type: 'string' }, example: 'Movie Reviews API' },
    });
  });
});

import type { Express } from 'express';
import { listOperations } from './document-shape.js';
import type { OpenApiDocument, RouteKey } from './document-shape.js';

export type { OpenApiDocument, RouteKey } from './document-shape.js';

// The docs-parity check (INV-11, E01-REQ-12). `compareRoutes` is pure: it takes the routes Express
// knows and the operations OpenAPI lists, so both directions are unit-testable. `listExpressRoutes`
// and `listOpenApiRoutes` produce those two lists from the real app and the real document.

export interface ParityInput {
  /** Express routes with their full path, e.g. `GET /api/v1/reviews/:id`. */
  express: RouteKey[];
  /** OpenAPI operations with their document path, e.g. `GET /reviews/{id}`. */
  openapi: RouteKey[];
  /** The document's server URL, e.g. `/api/v1`: Express paths under it match document paths. */
  serverPrefix: string;
}

export interface ParityResult {
  /** Express routes with no operation in the document. */
  undocumented: string[];
  /** Operations in the document with no Express route. */
  unrouted: string[];
}

/** The docs routes are not part of the API and are never documented. */
const isDocsPath = (path: string): boolean =>
  path === '/api-docs' || path === '/api-docs.json' || path.startsWith('/api-docs/');

/** The one route that is mounted twice, at the root and under the prefix (pair contract 3.4). */
const ROOT_TWIN = 'GET /health';

const toDocPath = (path: string): string => path.replace(/:(\w+)/g, '{$1}');
const keyOf = (method: string, path: string): string => `${method.toUpperCase()} ${path}`;
const sortedUnique = (keys: Iterable<string>): string[] => [...new Set(keys)].sort();

export function compareRoutes({ express, openapi, serverPrefix }: ParityInput): ParityResult {
  const underPrefix = new Set<string>();
  const outside = new Map<string, string>();
  for (const { method, path } of express) {
    if (isDocsPath(path)) continue;
    if (path.startsWith(`${serverPrefix}/`)) {
      underPrefix.add(keyOf(method, toDocPath(path.slice(serverPrefix.length))));
    } else {
      outside.set(keyOf(method, toDocPath(path)), path);
    }
  }

  const documented = new Set(openapi.map(({ method, path }) => keyOf(method, path)));
  const undocumented = [...underPrefix].filter((key) => !documented.has(key));
  // A route mounted outside the prefix is fine only as the root twin of `GET /health` under it;
  // anything else there has no place in a document whose server URL is the prefix.
  for (const key of outside.keys()) {
    if (key !== ROOT_TWIN || !underPrefix.has(key))
      undocumented.push(`${key} (outside ${serverPrefix})`);
  }
  const unrouted = [...documented].filter((key) => !underPrefix.has(key));
  return { undocumented: sortedUnique(undocumented), unrouted: sortedUnique(unrouted) };
}

export function listOpenApiRoutes(document: OpenApiDocument): RouteKey[] {
  return listOperations(document).map(({ method, path }) => ({ method, path }));
}

// Express 5 keeps routes in the `router` package. Since router 2.3.0 a Router answers
// `listRoutes()` with one entry per route or mounted router: its mount path, its methods (GET also
// lists HEAD) and, for a mounted router, the router itself. @types/express does not know it.
interface ListableRouter {
  listRoutes(): { path: unknown; methods?: string[]; router?: ListableRouter }[];
}

function joinPaths(prefix: string, path: string): string {
  const joined = `${prefix}/${path}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
  return joined.startsWith('/') ? joined : `/${joined}`;
}

function walk(router: ListableRouter, prefix: string, found: RouteKey[]): void {
  for (const entry of router.listRoutes()) {
    if (typeof entry.path !== 'string') {
      throw new Error(`Docs parity cannot read a route path of type ${typeof entry.path}.`);
    }
    const path = joinPaths(prefix, entry.path);
    if (entry.router) walk(entry.router, path, found);
    for (const method of entry.methods ?? []) {
      if (method !== 'HEAD') found.push({ method, path });
    }
  }
}

/**
 * Every route of the app with its full path, from `app.router`. HEAD is skipped (GET implies it).
 *
 * Known blind spots, because `listRoutes()` reports only routes and mounted routers:
 * - handlers mounted with `use()` (`app.use('/x', handler)`) are not routes, so they are not listed,
 *   and an undocumented endpoint built that way passes the parity check;
 * - a mounted sub-app (`app.use('/x', otherExpressApp)`) is not walked;
 * - an explicit `app.head(...)` is not listed (every HEAD is skipped, as GET implies it).
 * Every API route shall be registered with `defineRoute`, which uses `router.<method>`.
 */
export function listExpressRoutes(app: Express): RouteKey[] {
  const router = (app as unknown as { router?: Partial<ListableRouter> }).router;
  if (typeof router?.listRoutes !== 'function') {
    throw new Error(
      'Docs parity needs Router#listRoutes() (router 2.3 or newer, used by Express 5.3). Update the walk in src/docs/route-parity.ts for the installed version.',
    );
  }
  const found: RouteKey[] = [];
  walk(router as ListableRouter, '', found);
  return found;
}

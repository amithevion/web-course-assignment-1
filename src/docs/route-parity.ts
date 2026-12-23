import { Express } from 'express';
import { listOperations } from './document-shape';
import { OpenApiDocument, RouteKey } from './document-shape';

export type { OpenApiDocument, RouteKey } from './document-shape';

export interface ParityInput {
  express: RouteKey[];
  openapi: RouteKey[];
}

export interface ParityResult {
  undocumented: string[];
  unrouted: string[];
}

const isDocsPath = (path: string): boolean =>
  path === '/api-docs' || path === '/api-docs.json' || path.startsWith('/api-docs/');

const toDocPath = (path: string): string => path.replace(/:(\w+)/g, '{$1}');
const keyOf = (method: string, path: string): string => `${method.toUpperCase()} ${path}`;
const sortedUnique = (keys: Iterable<string>): string[] => [...new Set(keys)].sort();

export function compareRoutes({ express, openapi }: ParityInput): ParityResult {
  const routed = new Set<string>();
  for (const { method, path } of express) {
    if (!isDocsPath(path)) routed.add(keyOf(method, toDocPath(path)));
  }
  const documented = new Set(openapi.map(({ method, path }) => keyOf(method, path)));
  return {
    undocumented: sortedUnique([...routed].filter((key) => !documented.has(key))),
    unrouted: sortedUnique([...documented].filter((key) => !routed.has(key))),
  };
}

export function listOpenApiRoutes(document: OpenApiDocument): RouteKey[] {
  return listOperations(document).map(({ method, path }) => ({ method, path }));
}

interface ListableRouter {
  listRoutes(): { path: unknown; methods?: string[]; router?: ListableRouter }[];
}

function joinPaths(prefix: string, path: string): string {
  return `${prefix}/${path}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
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

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { z } from 'zod';
import { openApiRegistry } from '../../common/openapi_registry';
import { ALREADY_REVIEWED_MESSAGE } from '../../common/messages';
// Importing the route files registers their operations in `openApiRegistry` (AD-11).
import '../../routes/admin_routes';
import '../../routes/auth_routes';
import '../../routes/docs_routes';
import '../../routes/health_routes';
import '../../routes/movies_routes';
import '../../routes/reviews_routes';
import '../../routes/users_routes';

interface Media {
  schema?: z.ZodType;
  example?: unknown;
}
interface RouteConfig {
  path: string;
  method: string;
  summary?: string;
  tags?: string[];
  security?: unknown[];
  responses: Record<string, { content?: Record<string, Media> }>;
}

function reviewRoutes(): RouteConfig[] {
  return (openApiRegistry.definitions as { type: string; route?: RouteConfig }[])
    .filter((definition) => definition.type === 'route')
    .map((definition) => definition.route!)
    .filter((route) => route.tags?.includes('Reviews'));
}

const expected: [string, string, boolean, string[]][] = [
  ['get', '/movies/{movieId}/reviews', false, ['200', '400', '404']],
  ['post', '/movies/{movieId}/reviews', true, ['201', '400', '401', '404', '409']],
  ['get', '/reviews/{id}', false, ['200', '400', '404']],
  ['put', '/reviews/{id}', true, ['200', '400', '401', '403', '404']],
  ['delete', '/reviews/{id}', true, ['204', '400', '401', '403', '404']],
];

describe('review route docs (INV-11)', () => {
  it('registers exactly the five review operations under the Reviews tag', () => {
    const found = reviewRoutes()
      .map((route) => `${route.method} ${route.path}`)
      .sort();
    expect(found).toEqual(expected.map(([method, path]) => `${method} ${path}`).sort());
  });

  it.each(expected)(
    '%s %s documents auth=%s and the status codes %j',
    (method, path, protectedRoute, statuses) => {
      const route = reviewRoutes().find((r) => r.method === method && r.path === path)!;
      expect(Object.keys(route.responses).sort()).toEqual(statuses);
      expect(Boolean(route.security?.length)).toBe(protectedRoute);
      expect(route.summary).toMatch(/^(List|Add|Get|Update|Delete) /);
      for (const [status, response] of Object.entries(route.responses)) {
        const media = response.content?.['application/json'];
        if (status === '204') {
          expect(media).toBeUndefined();
          continue;
        }
        expect(media?.example).toBeDefined();
        expect(() => media!.schema!.parse(media!.example)).not.toThrow();
      }
    },
  );

  it('documents the 409 and 403 messages of EXPERIENCE.md', () => {
    const routes = reviewRoutes();
    const post = routes.find((r) => r.method === 'post')!;
    expect(post.responses['409']?.content?.['application/json']?.example).toEqual({
      error: { code: 'CONFLICT', message: ALREADY_REVIEWED_MESSAGE },
    });
    expect(ALREADY_REVIEWED_MESSAGE).toBe('You have already reviewed this movie.');
    const put = routes.find((r) => r.method === 'put')!;
    expect(put.responses['403']?.content?.['application/json']?.example).toEqual({
      error: { code: 'FORBIDDEN', message: "Only the review's author or an admin can change it." },
    });
  });

  it('writes the 409 text through the constant: no source file spells it out except common/messages.ts', () => {
    const srcDir = join(process.cwd(), 'src');
    const sourceFiles = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(full);
        return entry.name.endsWith('.ts') ? [full] : [];
      });
    const spelled = sourceFiles(srcDir)
      .filter((file) => readFileSync(file, 'utf8').includes('You have already reviewed'))
      .map((file) => relative(srcDir, file));
    expect(spelled).toEqual(['common/messages.ts']);
  });

  it('INV-11: documents GET /users/me/reviews under Users, protected, with 200, 400 and 401 examples', () => {
    const route = (openApiRegistry.definitions as { type: string; route?: RouteConfig }[])
      .filter((definition) => definition.type === 'route')
      .map((definition) => definition.route!)
      .find((r) => r.method === 'get' && r.path === '/users/me/reviews');
    expect(route).toBeDefined();
    expect(route!.tags).toEqual(['Users']);
    expect(route!.summary).toMatch(/^List /);
    expect(route!.security?.length).toBeGreaterThan(0);
    expect(Object.keys(route!.responses).sort()).toEqual(['200', '400', '401']);
    for (const response of Object.values(route!.responses)) {
      const media = response.content?.['application/json'];
      expect(media?.example).toBeDefined();
      expect(() => media!.schema!.parse(media!.example)).not.toThrow();
    }
  });
});

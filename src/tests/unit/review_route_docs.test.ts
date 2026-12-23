import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi_registry';
import { ALREADY_REVIEWED_MESSAGE } from '../../common/messages';
// Importing the route files registers their operations in `openApiRegistry` (AD-11).
import '../../routes/auth_route';
import '../../routes/docs_route';
import '../../routes/health_route';
import '../../routes/index';
import '../../routes/movie_route';
import '../../routes/review_route';
import '../../routes/user_route';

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
  ['get', '/reviews', false, ['200', '400', '404']],
  ['post', '/reviews', true, ['201', '400', '401', '403', '404']],
  ['get', '/reviews/{id}', false, ['200', '400', '404']],
  ['put', '/reviews/{id}', true, ['200', '400', '401', '403', '404']],
  ['delete', '/reviews/{id}', true, ['204', '400', '401', '403', '404']],
];

describe('review route docs (INV-11)', () => {
  test('registers exactly the five review operations, all under /reviews under the Reviews tag', () => {
    const found = reviewRoutes()
      .map((route) => `${route.method} ${route.path}`)
      .sort();
    expect(found).toEqual(expected.map(([method, path]) => `${method} ${path}`).sort());
  });

  test.each(expected)(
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
        if (status === '401') {
          // `authenticate` answers `res.sendStatus(401)`: plain text, no JSON.
          expect(media).toBeUndefined();
          expect(response.content?.['text/plain']?.example).toBe('Unauthorized');
          continue;
        }
        if (status === '403' && !media) {
          // The token failed in `authenticate`: `res.status(403).send(err.message)`.
          expect(response.content?.['text/html']?.example).toBe('jwt expired');
          continue;
        }
        expect(media?.example).toBeDefined();
        expect(() => media!.schema!.parse(media!.example)).not.toThrow();
      }
    },
  );

  test('documents the duplicate review as a 400 and the foreign edit as a 403 with the error body', () => {
    const routes = reviewRoutes();
    const post = routes.find((r) => r.method === 'post')!;
    expect(post.responses['409']).toBeUndefined();
    expect(post.responses['400']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: ALREADY_REVIEWED_MESSAGE,
    });
    expect(ALREADY_REVIEWED_MESSAGE).toBe('You have already reviewed this movie.');
    const put = routes.find((r) => r.method === 'put')!;
    expect(put.responses['403']?.content?.['application/json']?.example).toEqual({
      status: 'fail',
      message: "Only the review's author or an admin can change it.",
    });
    expect(put.responses['403']?.content?.['text/html']?.example).toBe('jwt expired');
  });

  test('writes the duplicate-review text through the constant: no source file spells it out except common/messages.ts', () => {
    const srcDir = join(process.cwd(), 'src');
    const sourceFiles = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(full);
        return entry.name.endsWith('.ts') ? [full] : [];
      });
    const spelled = sourceFiles(srcDir)
      .filter((file) => readFileSync(file, 'utf8').includes('You have already reviewed'))
      .map((file) => relative(srcDir, file).replaceAll('\\', '/'));
    expect(spelled).toEqual(['common/messages.ts']);
  });

  test('INV-11: documents GET /reviews with the movie and user filters, and no /users/me/reviews or /movies/{movieId}/reviews', () => {
    const all = (openApiRegistry.definitions as { type: string; route?: RouteConfig }[])
      .filter((definition) => definition.type === 'route')
      .map((definition) => definition.route!);
    expect(all.find((r) => r.path === '/users/me/reviews')).toBeUndefined();
    expect(all.find((r) => r.path === '/movies/{movieId}/reviews')).toBeUndefined();
    const list = all.find((r) => r.method === 'get' && r.path === '/reviews')!;
    const doc = new OpenApiGeneratorV31(openApiRegistry.definitions).generateDocument({
      openapi: '3.1.0',
      info: { title: 't', version: '1' },
    });
    const parameters = doc.paths?.['/reviews']?.get?.parameters as { name: string; in: string }[];
    expect(parameters.map((p) => `${p.in}:${p.name}`).sort()).toEqual([
      'query:movie',
      'query:user',
    ]);
    expect(list.tags).toEqual(['Reviews']);
    expect(list.security).toBeUndefined();
  });
});

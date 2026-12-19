import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openApiRegistry } from '../../common/openapi_registry';
// Importing the route files registers their operations in `openApiRegistry` (AD-11).
import '../../routes/auth_route';
import '../../routes/health_route';
import '../../routes/index';
import '../../routes/movie_route';
import '../../routes/review_route';
import '../../routes/user_route';

// E01-REQ-152: the root `request.rest` has one `###` block per route, as the lectures show, and
// it follows the routes: no `/api/v1`, the refresh token in the header, review filters as queries.

const file = readFileSync(join(process.cwd(), 'request.rest'), 'utf8');
const blocks = file.split(/^### /m).slice(1);

/** `GET {{baseUrl}}/reviews/{{reviewId}}?x=1` becomes `GET /reviews/{id}` for the comparison. */
function requestKey(block: string): string | undefined {
  const line = block.split('\n').find((candidate) => /^(GET|POST|PUT|DELETE) /.test(candidate));
  if (!line) return undefined;
  const [method, url] = line.split(' ') as [string, string];
  const path = url
    .replace('{{baseUrl}}', '')
    .replace(/\?.*$/, '')
    .replace(/\/\{\{\w+\}\}/g, '/{id}');
  return `${method} ${path}`;
}

const documented = (
  openApiRegistry.definitions as { type: string; route?: { method: string; path: string } }[]
)
  .filter((definition) => definition.type === 'route')
  .map(({ route }) => `${route!.method.toUpperCase()} ${route!.path}`);
const requests = blocks.map(requestKey);

describe('request.rest (E01-REQ-152)', () => {
  test('has a ### block with a title and a request for every documented route', () => {
    for (const key of documented) expect(requests).toContain(key);
    for (const block of blocks) expect(block.split('\n')[0]!.trim().length).toBeGreaterThan(0);
  });

  test('holds no request for a route that does not exist (the docs routes are the only extra)', () => {
    const extra = requests.filter((key) => !documented.includes(key!));
    expect(extra).toEqual(['GET /api-docs', 'GET /api-docs.json']);
  });

  test('sends tokens as `JWT <token>`, the refresh token in the header with no body, and no /api/v1', () => {
    expect(file).not.toMatch(/api\/v1|Bearer/);
    for (const route of ['/auth/refreshToken', '/auth/logout']) {
      const block = blocks.find((candidate) => requestKey(candidate)?.endsWith(route))!;
      expect(block).toMatch(/^Authorization: JWT \{\{\w+\.response\.body\.refreshToken\}\}$/m);
      expect(block).not.toMatch(/Content-Type|\{\s*"/);
    }
  });

  test('runs top to bottom: Logout sends the token that Refresh returned, not the one Refresh used', () => {
    const named = (key: string) => {
      const block = blocks.find((candidate) => requestKey(candidate)?.endsWith(key))!;
      return {
        name: /^# @name (\w+)$/m.exec(block)?.[1],
        token: /^Authorization: JWT \{\{(\w+)\.response\.body\.refreshToken\}\}$/m.exec(block)?.[1],
      };
    };
    const login = named('/auth/login');
    const refresh = named('/auth/refreshToken');
    const logout = named('/auth/logout');
    expect(login.name).toBe('login');
    expect(refresh.name).toBe('refresh');
    expect(refresh.token).toBe(login.name);
    expect(logout.token).toBe(refresh.name);
    expect(logout.token).not.toBe(refresh.token);
    expect(file).toContain('@accessToken = {{login.response.body.accessToken}}');
    expect(file).not.toMatch(/\{\{refreshToken\}\}/);
  });

  test('writes the create review body with the movie in it and the filters as query parameters', () => {
    const post = blocks.find((block) => requestKey(block) === 'POST /reviews')!;
    expect(post).toContain('"movie": "{{movieId}}"');
    expect(file).toContain('/reviews?movie={{movieId}}');
    expect(file).toContain('/reviews?user={{userId}}');
  });
});

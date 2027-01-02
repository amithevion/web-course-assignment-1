import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openApiRegistry } from '../../common/openapi_registry';
// Importing the routes registers their operations in `openApiRegistry`.
import '../../routes/auth_route';
import '../../routes/docs_route';
import '../../routes/health_route';
import '../../routes/index';
import '../../routes/movie_route';
import '../../routes/review_route';
import '../../routes/user_route';

const root = process.cwd();
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const catalog = readFileSync(join(root, 'docs/catalog-admin.md'), 'utf8');
const scripts = (
  JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>;
  }
).scripts;

function section(title: string): string {
  const start = readme.indexOf(`\n## ${title}\n`);
  expect(start).toBeGreaterThan(-1);
  const rest = readme.slice(start + 1);
  const next = rest.indexOf('\n## ', 3);
  return next === -1 ? rest : rest.slice(0, next);
}

describe('README API table', () => {
  const rows = section('API')
    .split('\n')
    .filter((line) => /^\| (GET|POST|PUT|PATCH|DELETE) /.test(line))
    .map((line) => line.split('|').map((cell) => cell.trim().replace(/`/g, '')));
  const listed = rows.map(([, method, path]) => `${method} ${path}`);

  test('lists every documented route once, and the two docs routes', () => {
    const registered = (
      openApiRegistry.definitions as { type: string; route?: { method: string; path: string } }[]
    )
      .filter((definition) => definition.type === 'route')
      .map(({ route }) => `${route!.method.toUpperCase()} ${route!.path}`);
    expect([...listed].sort()).toEqual(
      [...registered, 'GET /api-docs', 'GET /api-docs.json'].sort(),
    );
  });

  test('updates are PATCH; only the role, which is replaced whole, is a PUT', () => {
    expect(listed.filter((key) => key.startsWith('PATCH'))).toEqual([
      'PATCH /reviews/{id}',
      'PATCH /movies/{id}',
    ]);
    expect(listed.filter((key) => key.startsWith('PUT'))).toEqual(['PUT /users/{id}/role']);
  });

  test('says the token is sent as `Bearer <token>`, with no JWT prefix and no /api/v1 prefix', () => {
    expect(section('API')).toContain('`Authorization: Bearer <token>`');
    expect(readme).not.toMatch(/JWT <|\/api\/v1/);
  });
});

describe('README run steps', () => {
  test('names every variable of .env.example', () => {
    const example = readFileSync(join(root, '.env.example'), 'utf8');
    const names = [...example.matchAll(/^([A-Z_]+)=/gm)].map((match) => match[1]!);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(section('Run it')).toContain(`\`${name}\``);
  });

  test('names the install, seed, start and test commands', () => {
    for (const command of ['npm ci', 'npm run seed', 'npm run devstart', 'npm start', 'npm test']) {
      expect(readme).toContain(command);
    }
  });

  test.each([
    ['README.md', readme],
    ['docs/catalog-admin.md', catalog],
  ])('%s only mentions npm scripts that exist', (_name, text) => {
    const used = [...text.matchAll(/npm run ([\w:-]+)/g)].map((match) => match[1]!);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !(name in scripts))).toEqual([]);
  });

  test('links only to files that exist', () => {
    const links = [...readme.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)(?:#[^)]*)?\)/g)].map(
      (match) => match[1]!,
    );
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => !existsSync(join(root, dirname('README.md'), link)))).toEqual([]);
  });
});

describe('README content', () => {
  test('does not split the project between the partners', () => {
    expect(readme).not.toMatch(/half [ab]\b|partner/i);
  });

  test.each(['Permissions', 'Reviews', 'Ratings', 'Deletes', 'Tokens'])(
    'has a decision line for %s',
    (label) => {
      expect(section('Design decisions')).toMatch(new RegExp(`^- \\*\\*${label}\\.\\*\\*`, 'm'));
    },
  );
});

describe('README login steps', () => {
  test('name register, login, refresh and logout and the Bearer header', () => {
    for (const part of [
      '/auth/register',
      '/auth/login',
      '/auth/refresh-token',
      '/auth/logout',
      'Bearer <token>',
    ]) {
      expect(section('API')).toContain(part);
    }
  });
});

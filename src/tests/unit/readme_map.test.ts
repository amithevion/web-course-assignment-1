import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openApiRegistry } from '../../common/openapi_registry';
// Importing the route files registers their operations in `openApiRegistry` (AD-11).
import '../../routes/auth_route';
import '../../routes/docs_route';
import '../../routes/health_route';
import '../../routes/index';
import '../../routes/movie_route';
import '../../routes/review_route';
import '../../routes/user_route';

// E01-REQ-22, E01-REQ-23, E01-REQ-24. The README is the grader's entry point, so its map, its
// route table and its commands are checked here. Half B rows ("Half B (partner)") are only
// checked for presence: the partner's files land with their half and are checked at the
// integration checkpoint (epic Decision 2026-12-17).

const root = process.cwd();
const readme = readFileSync(join(root, 'README.md'), 'utf8');

/** The text of a `## Heading` section, up to the next `## ` heading. */
function section(title: string): string {
  const start = readme.indexOf(`\n## ${title}\n`);
  expect(start).toBeGreaterThan(-1);
  const rest = readme.slice(start + 1);
  const next = rest.indexOf('\n## ', 3);
  return next === -1 ? rest : rest.slice(0, next);
}

function tableRows(text: string): string[][] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('|') && !/^\|\s*-/.test(line))
    .map((line) =>
      line
        .slice(1, line.lastIndexOf('|'))
        .split('|')
        .map((cell) => cell.trim()),
    );
}

describe('requirement map (E01-REQ-22)', () => {
  const rows = tableRows(section('Requirement map')).filter((cells) => /^A-\d\d$/.test(cells[0]!));
  const ids = Array.from({ length: 16 }, (_, index) => `A-${String(index + 1).padStart(2, '0')}`);

  test('has exactly one row for each of A-01 to A-16', () => {
    expect(rows.map((cells) => cells[0])).toEqual(ids);
  });

  test.each(ids)('%s names its requirement, an endpoint or artifact, and an owner', (id) => {
    const [, requirement, artifact, owner] = rows.find((cells) => cells[0] === id)!;
    expect(requirement).toBeTruthy();
    expect(artifact).toBeTruthy();
    expect(owner).toMatch(/^(Half A|Half A \+ Half B \(partner\)|Half B \(partner\))$/);
  });

  test('cites at least one existing test or evidence file for every Half A row', () => {
    const problems: string[] = [];
    for (const [id, , , owner, evidence] of rows) {
      if (!owner!.startsWith('Half A')) continue;
      const paths = [...evidence!.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
      if (paths.length === 0) problems.push(`${id}: no test or evidence file cited`);
      for (const path of paths) {
        if (!existsSync(join(root, path))) problems.push(`${id}: ${path} does not exist`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('cites at least one file under src/tests/ for every Half A row except the process rows', () => {
    const process = new Set(['A-13', 'A-15']);
    const missing = rows
      .filter(([id, , , owner]) => owner!.startsWith('Half A') && !process.has(id!))
      .filter(([, , , , evidence]) => !/`src\/tests\//.test(evidence!))
      .map(([id]) => id);
    expect(missing).toEqual([]);
  });

  test('gives Swagger UI (A-10) to Half A and cites the docs-parity test', () => {
    const [, , artifact, owner, evidence] = rows.find(([id]) => id === 'A-10')!;
    expect(owner).toBe('Half A');
    expect(artifact).toContain('/api-docs');
    expect(evidence).toContain('`src/tests/api/docs-parity.test.ts`');
    expect(evidence).toContain('`src/tests/api/docs.test.ts`');
  });

  test('marks the movie rows as the partner’s', () => {
    expect(rows.find(([id]) => id === 'A-02')?.[3]).toBe('Half B (partner)');
  });
});

describe('API overview (E01-REQ-22)', () => {
  const rows = tableRows(section('API overview')).filter((cells) =>
    /^(GET|POST|PUT|DELETE)$/.test(cells[0]!),
  );
  const owned = (owner: string) => rows.filter((cells) => cells[3] === owner);
  const toDocsPath = (path: string) => path.replace(/^\/api\/v1/, '').replace(/ .*$/, '');

  test('lists 22 routes: 14 for Half A and 8 for Half B', () => {
    expect(rows).toHaveLength(22);
    expect(owned('Half A')).toHaveLength(14);
    expect(owned('Half B (partner)')).toHaveLength(8);
  });

  test('gives the two docs routes to Half A', () => {
    const docs = rows.filter(([, path]) => /^`\/api-docs/.test(path!));
    expect(docs.map((cells) => cells[1]!.replace(/`/g, ''))).toEqual([
      '/api-docs',
      '/api-docs.json',
    ]);
    expect(docs.map((cells) => cells[3])).toEqual(['Half A', 'Half A']);
  });

  test('E03-REQ-20: Update routes use PUT, and the README lists no PATCH route', () => {
    const puts = rows
      .filter((cells) => cells[0] === 'PUT')
      .map((cells) => cells[1]!.replace(/`/g, ''));
    expect(puts).toEqual(['/reviews/{id}', '/movies/{id}', '/users/{id}/role']);
    expect(readme).not.toMatch(/\bPATCH\b/);
  });

  test('lists no route twice', () => {
    const keys = rows.map(([method, path]) => `${method} ${toDocsPath(path!.replace(/`/g, ''))}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test('has every documented route in the table, and every Half A row documented (the docs routes are not documented by design)', () => {
    const registered = (
      openApiRegistry.definitions as { type: string; route?: { method: string; path: string } }[]
    )
      .filter((definition) => definition.type === 'route')
      .map((definition) => `${definition.route!.method.toUpperCase()} ${definition.route!.path}`);
    const listed = rows.map(([method, path]) => `${method} ${toDocsPath(path!.replace(/`/g, ''))}`);
    const isDocsRoute = (key: string) => key.split(' ')[1]!.startsWith('/api-docs');
    expect(
      listed.filter((key) => !registered.includes(key) && !isPartnerRow(key) && !isDocsRoute(key)),
    ).toEqual([]);
    expect(registered.filter((key) => !listed.includes(key))).toEqual([]);

    function isPartnerRow(key: string): boolean {
      const row = rows.find(
        ([method, path]) => `${method} ${toDocsPath(path!.replace(/`/g, ''))}` === key,
      );
      return row?.[3] === 'Half B (partner)';
    }
  });
});

describe('Swagger UI is Half A work (pair contract 3.4)', () => {
  test('no longer calls Swagger UI or the docs-parity test the partner’s', () => {
    expect(readme).not.toMatch(/Swagger UI \(Half B\)/);
    const half = tableRows(section('Pair split'));
    const [, halfARoutes, halfBRoutes] = half.find((cells) => cells[0] === 'Routes')!;
    expect(halfARoutes).toContain('/api-docs');
    expect(halfBRoutes).not.toContain('/api-docs');
    const [, halfAFolders, halfBFolders] = half.find((cells) => cells[0] === 'Folders')!;
    expect(halfAFolders).toContain('src/docs');
    expect(halfBFolders).not.toContain('src/docs');
    expect(readme).toContain(`pair-contract-movie-reviews-api.md) (version ${contractVersion()})`);
  });
});

const CONTRACT = join(
  root,
  '_bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md',
);

function contractVersion(): string {
  return /^version:\s*(\S+)/m.exec(readFileSync(CONTRACT, 'utf8'))![1];
}

describe('pair split section agrees with the pair contract (story 1.9 review)', () => {
  const withoutSlashes = (cell: string): string => cell.replace(/\/`/g, '`');
  const contractFiles = (cell: string): string[] =>
    (cell.match(/`[^`]+`/g) ?? []).map((file) => file.replace(/\/`$/, '`'));

  test('names the same Half A and Half B files and folders as the contract "Files owned" row', () => {
    const contractRow = readFileSync(CONTRACT, 'utf8')
      .split('\n')
      .find((line) => line.startsWith('| Files owned |'))!;
    const [, , contractA, contractB] = contractRow.split('|').map((cell) => cell.trim());
    const [, readmeA, readmeB] = tableRows(section('Pair split')).find(
      (cells) => cells[0] === 'Folders',
    )!;
    for (const file of contractFiles(contractB)) expect(withoutSlashes(readmeB)).toContain(file);
    for (const file of contractFiles(contractA)) expect(withoutSlashes(readmeA)).toContain(file);
    expect(readmeB).toContain('src/controllers/movie_controller.ts');
    expect(readme).not.toContain('movies_controller.ts');
    expect(readme).not.toContain('admin_controller.ts');
  });
});

describe('pair split section (story 1.5 review follow-up 5)', () => {
  test('names the four Half B files that contract 4.0 lists, besides its routes and controllers', () => {
    const half = tableRows(section('Pair split'));
    const [, , halfBFolders] = half.find((cells) => cells[0] === 'Folders')!;
    for (const file of [
      'src/schemas/movie_schemas.ts',
      'src/schemas/admin_schemas.ts',
      'src/services/movie_service.ts',
      'src/services/register_half_b_ports.ts',
    ]) {
      expect(halfBFolders).toContain(file);
    }
  });

  test('says that jest.setup.ts loads .env.test, that the tests use the local MONGO_URI database and that a shell variable wins', () => {
    expect(readme).not.toMatch(/never overridden/i);
    const testing = section('Testing');
    expect(testing).toContain('`jest.setup.ts`');
    expect(testing).toContain('`.env.test`');
    expect(testing).toContain('MONGO_URI');
    expect(testing).toMatch(/shell already exports wins over `.env.test`/);
    expect(readme).not.toMatch(/in-memory|mongodb-memory-server|MONGODB_URI/);
  });

  test('says the tests run one file at a time through npm test (--runInBand)', () => {
    const testing = section('Testing');
    expect(testing).toContain('`--runInBand`');
    expect(testing).toContain('npm test');
  });
});

describe('tokens, env and the demo (story 1.6)', () => {
  const run = section('Run it');

  test('lists the four token variables and not the old ones in the env table', () => {
    for (const name of [
      'ACCESS_TOKEN_SECRET',
      'TOKEN_EXPIRATION',
      'REFRESH_TOKEN_SECRET',
      'REFRESH_TOKEN_EXPIRATION',
    ]) {
      expect(run).toContain(`\`${name}\``);
    }
    expect(readme).not.toMatch(/JWT_SECRET|JWT_EXPIRES_IN/);
    expect(run).toMatch(/openssl rand -hex 64/);
  });

  test('documents refresh and logout in the API overview with their statuses', () => {
    const rows = tableRows(section('API overview'));
    const refresh = rows.find((cells) => cells[1] === '`/auth/refreshToken`')!;
    const logout = rows.find((cells) => cells[1] === '`/auth/logout`')!;
    expect(refresh[0]).toBe('POST');
    expect(logout[0]).toBe('POST');
    expect(refresh[4]).toMatch(/new pair|rotat/i);
    expect(logout[4]).toMatch(/200.*empty body/);
    const register = rows.find((cells) => cells[1] === '`/auth/register`')!;
    expect(register[4]).toMatch(/200.*user.*no token/i);
  });

  test('walks register, login, accessToken, refresh, reuse and logout in the demo script', () => {
    const demo = section('Demo script');
    for (const part of [
      '/auth/register',
      '/auth/login',
      'accessToken',
      'refreshToken',
      '/auth/refreshToken',
      '/auth/logout',
      'JWT $ACCESS',
    ]) {
      expect(demo).toContain(part);
    }
    expect(demo).not.toMatch(/\.token\b|\$TOKEN\b/);
  });

  test('says the stored refresh tokens are capped at 10 (oldest iat dropped) and long-expired ones dropped', () => {
    const decisions = section('Design decisions');
    expect(decisions).toMatch(/drop tokens that expired more than a minute ago/);
    expect(decisions).toMatch(/keeps at most 10 tokens/);
    expect(decisions).toMatch(
      /drops the token with the oldest issue time \(`iat`\), not the first array entry/,
    );
    expect(decisions).toMatch(/replaces its token in place/);
    expect(decisions).toMatch(/next refresh is treated as reuse and signs out all/);
  });

  test('says the token is sent as `JWT <token>`, with no /api/v1 prefix and no Bearer scheme in the docs', () => {
    expect(readme).toMatch(/`JWT <token>`/);
    expect(readme).not.toMatch(/`Bearer <token>`/);
    expect(readme).not.toMatch(/\/api\/v1\/(auth|users|reviews|movies)/);
  });
});

describe('lecture layout and Jest commands (story 1.5)', () => {
  test('shows the lecture layout in the project structure section', () => {
    const text = section('Project structure and layering');
    for (const part of ['routes/', 'controllers/', 'models/', 'common/', 'appPromise']) {
      expect(text).toContain(part);
    }
    expect(text).toContain('BaseController');
    expect(text).not.toContain('src/modules');
    expect(text).not.toMatch(/repositor(y|ies)\*\* do/i);
  });

  test('names the Jest commands, the coverage report and the dev server in Run it and Testing', () => {
    const run = section('Run it');
    for (const command of ['npm test', 'npm run devstart', 'npm start']) {
      expect(run).toContain(command);
    }
    expect(run).toContain('coverage/lcov-report/index.html');
    const testing = section('Testing');
    expect(testing).toContain('Jest');
    expect(testing).toContain('.env.test');
    expect(readme).not.toMatch(/vitest|tsx watch|test:coverage|\.testenv/i);
  });
});

describe('design decisions (E01-REQ-23)', () => {
  const text = section('Design decisions');

  test.each(['Permissions', 'Creator stored', 'One review per movie', 'Rating scale', 'Cascades'])(
    'has a decision line for %s',
    (label) => {
      expect(text).toMatch(new RegExp(`^- \\*\\*${label}\\.\\*\\*`, 'm'));
    },
  );
});

describe('run and demo steps (E01-REQ-24)', () => {
  const scripts = (
    JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    }
  ).scripts;

  test('only mentions npm scripts that exist', () => {
    const used = [...readme.matchAll(/npm run ([\w:-]+)/g)].map((match) => match[1]!);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !(name in scripts))).toEqual([]);
  });

  test.each(['install', 'test', 'dev', 'build', 'seed', 'coverage', 'lint', 'typecheck'])(
    'mentions the %s step',
    (word) => {
      expect(section('Run it').toLowerCase()).toContain(word);
    },
  );

  test('tells the reader to install MongoDB locally first (Docker second) and to look at it in Compass', () => {
    const run = section('Run it');
    expect(run).toMatch(/Install MongoDB/);
    expect(run).toContain('Compass');
    expect(run.indexOf('MongoDB Community')).toBeLessThan(run.indexOf('docker run'));
  });

  test('has a demo script', () => {
    expect(section('Demo script')).toMatch(/curl/);
  });

  test('links only to files that exist', () => {
    const links = [...readme.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)(?:#[^)]*)?\)/g)].map(
      (match) => match[1]!,
    );
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => !existsSync(join(root, dirname('README.md'), link)))).toEqual([]);
  });
});

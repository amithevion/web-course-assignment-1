import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Story 1.12 (E01-REQ-156 to E01-REQ-168): the layout and the style of the test files follow the
// lecture decks (02 A s46 to s54, 02 B s20 to s27). They are read from the test files themselves.

const root = process.cwd();
const tests = join(root, 'src', 'tests');
// Windows returns `unit\name.test.ts`; the checks below compare with `/`.
const files = readdirSync(tests, { recursive: true, encoding: 'utf8' })
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => file.endsWith('.test.ts'));
const read = (file: string) => readFileSync(join(tests, file), 'utf8');
const apiFiles = ['auth', 'review', 'user', 'movie', 'docs', 'app', 'health'].map(
  (name) => `${name}.test.ts`,
);
// This file spells the forbidden names in its own patterns.
const others = files.filter((file) => file !== 'unit/test_layout.test.ts');

describe('the folders (E01-REQ-156, E01-REQ-157, E01-REQ-158)', () => {
  test.each(apiFiles)('the API tests of the app live in the flat file src/tests/%s', (file) => {
    expect(existsSync(join(tests, file))).toEqual(true);
  });

  test('there is no src/tests/api and no src/tests/helpers folder', () => {
    expect(existsSync(join(tests, 'api'))).toEqual(false);
    expect(existsSync(join(tests, 'helpers'))).toEqual(false);
  });

  test('every other test file sits in unit or integration, named in snake_case after its module', () => {
    const rest = files.filter((file) => !apiFiles.includes(file));
    expect(rest.length).toBeGreaterThan(0);
    for (const file of rest) {
      expect(file).toMatch(/^(unit|integration)\/[a-z0-9_]+\.test\.ts$/);
    }
  });
});

describe('the style (E01-REQ-159, E01-REQ-160, E01-REQ-161, E01-REQ-162)', () => {
  test('no test imports a helper module or names a removed helper', () => {
    // contract_docs.test.ts quotes `api()` to check that the contract no longer says it.
    const offenders = others
      .filter((file) => file !== 'unit/contract_docs.test.ts')
      .filter((file) =>
        /from '\.\.\/(\.\.\/)?helpers|\bsetupTestDb\b|\binsertMovie\b|\bbearer\(|\bapi\(\)|\bloginAs\(/.test(
          read(file),
        ),
      );
    expect(offenders).toEqual([]);
  });

  test('every test uses test( and none uses it(', () => {
    const offenders = others.filter((file) => /(^|[^\w.$])it(\.each)?\(/m.test(read(file)));
    expect(offenders).toEqual([]);
  });

  test('every file that uses the database awaits appPromise in beforeAll and closes the connection in afterAll', () => {
    const usesDatabase = others.filter((file) => /from '(\.\.\/)+app'/.test(read(file)));
    expect(usesDatabase.length).toBeGreaterThan(apiFiles.length);
    for (const file of usesDatabase) {
      const source = read(file);
      if (file === 'app.test.ts' || file === 'integration/app_connection_logs.test.ts') continue;
      expect({
        file,
        awaits: /beforeAll\(async \(\) => \{[\s\S]*?await appPromise/.test(source),
      }).toEqual({
        file,
        awaits: true,
      });
      expect({
        file,
        closes:
          /afterAll\(\(done\) => \{\s*mongoose\.connection\.close\(\);\s*done\(\);\s*\}\);/.test(
            source,
          ),
      }).toEqual({ file, closes: true });
    }
  });

  test('the API files have no beforeEach that cleans the database', () => {
    for (const file of apiFiles) {
      expect({ file, clean: /beforeEach\([\s\S]*?deleteMany/.test(read(file)) }).toEqual({
        file,
        clean: false,
      });
    }
  });

  test('the API files check statuses with res.statusCode and send the JWT header', () => {
    for (const file of ['auth.test.ts', 'review.test.ts', 'user.test.ts']) {
      const source = read(file);
      expect(source).toContain('expect(res.statusCode).toEqual(');
      expect(source).toContain("'Authorization', 'JWT ' +");
      expect(source).not.toMatch(/\.status\)\.toBe\(/);
      expect(source).not.toContain('Bearer ');
    }
  });
});

describe('the sign-in and the auth flow (E01-REQ-163, E01-REQ-164, E01-REQ-165, E01-REQ-166)', () => {
  test('API files register a member in beforeAll and log in through the API', () => {
    for (const file of ['auth.test.ts', 'review.test.ts', 'user.test.ts']) {
      const source = read(file);
      expect(source).toMatch(/beforeAll\(async \(\) => \{[\s\S]*?post\('\/auth\/register'\)/);
      expect(source).toContain("post('/auth/login')");
      expect(source).toContain('loginUser');
    }
  });

  test('auth.test.ts holds the lecture flow', () => {
    const source = read('auth.test.ts');
    expect(source).toContain("request(app).get('/')");
    expect(source).toContain("process.env.TOKEN_EXPIRATION = '3s'");
    expect(source).toContain('jest.setTimeout(30000)');
    expect(source).toContain("post('/auth/refreshToken')");
    expect(source).toContain("post('/auth/logout')");
    expect(source).toContain('Password is required.');
  });

  test('the scripts test_auth, test_review and test_user run flat files that exist', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    for (const name of ['auth', 'review', 'user']) {
      expect(pkg.scripts[`test_${name}`]).toContain(`./src/tests/${name}.test.ts`);
      expect(existsSync(join(tests, `${name}.test.ts`))).toEqual(true);
    }
  });
});

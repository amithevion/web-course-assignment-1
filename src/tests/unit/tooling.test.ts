import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import dotenv from 'dotenv';

// Story 1.8 (lecture tooling, config and env): the package, tsconfig, ESLint and env files follow
// the lecture decks, and nothing reads the environment through a config module.

const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json')) as {
  main: string;
  author: string;
  license: string;
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe('package.json (E01-REQ-46, E01-REQ-47, E01-REQ-48, E01-REQ-62)', () => {
  test('has the npm init fields main, author and license', () => {
    expect(pkg.main).toBe('dist/src/server.js');
    expect(pkg.author).toBeTruthy();
    expect(pkg.license).toBe('ISC');
  });

  test('has exactly the lecture scripts', () => {
    expect(pkg.scripts).toEqual({
      devstart: 'nodemon ./src/server.ts',
      start: 'tsc && node dist/src/server.js',
      lint: 'eslint .',
      format: 'prettier --write .',
      typecheck: 'tsc --noEmit',
      // Half B's seed script (pair contract 4.2 says its PR adds this line back).
      seed: 'ts-node scripts/seed.ts',
      test: 'tsc && jest --detectOpenHandles --coverage --forceExit --runInBand',
      test_auth: 'tsc && jest ./src/tests/auth.test.ts --detectOpenHandles --forceExit',
      test_review: 'tsc && jest ./src/tests/review.test.ts --detectOpenHandles --forceExit',
      test_user: 'tsc && jest ./src/tests/user.test.ts --detectOpenHandles --forceExit',
      test_movie: 'tsc && jest ./src/tests/movie.test.ts --detectOpenHandles --forceExit',
    });
  });

  test('has no build or test:coverage script', () => {
    for (const name of ['build', 'test:coverage']) {
      expect(pkg.scripts).not.toHaveProperty(name);
    }
  });

  test('lists body-parser, @types/body-parser and globals, and no in-memory MongoDB', () => {
    expect(pkg.dependencies['body-parser']).toBeDefined();
    expect(pkg.devDependencies['@types/body-parser']).toBeDefined();
    expect(pkg.devDependencies.globals).toBeDefined();
    expect(pkg.devDependencies).not.toHaveProperty('mongodb-memory-server');
    expect(pkg.dependencies).not.toHaveProperty('mongodb-memory-server');
  });
});

describe('tsconfig.json (E01-REQ-49, E01-REQ-50)', () => {
  const tsconfig = JSON.parse(read('tsconfig.json')) as {
    compilerOptions: Record<string, unknown>;
    include: string[];
    [key: string]: unknown;
  };

  test('is the only tsconfig for the build', () => {
    expect(existsSync(join(root, 'tsconfig.build.json'))).toBe(false);
  });

  test('holds the lecture options', () => {
    expect(tsconfig.compilerOptions).toMatchObject({
      module: 'commonjs',
      esModuleInterop: true,
      target: 'es6',
      sourceMap: true,
      outDir: 'dist',
      strict: true,
    });
    // `scripts` holds Half B's seed script (pair contract 4.2).
    expect(tsconfig.include).toEqual(['src', 'scripts']);
  });

  test('adds only the options that TypeScript 6 needs, each recorded in lectures.md', () => {
    const lectureOptions = ['module', 'esModuleInterop', 'target', 'sourceMap', 'outDir', 'strict'];
    const extras = Object.keys(tsconfig.compilerOptions)
      .filter((name) => !lectureOptions.includes(name))
      .sort();
    expect(extras).toEqual(['lib', 'rootDir', 'types']);
    const lectures = read('_bmad-output/initiative-movie-reviews-api/lectures.md');
    for (const name of extras) expect(lectures).toContain(`\`${name}\``);
  });

  test('has no moduleResolution and none of the strictness extras', () => {
    for (const name of [
      'moduleResolution',
      'noUncheckedIndexedAccess',
      'noImplicitOverride',
      'isolatedModules',
      'skipLibCheck',
      'forceConsistentCasingInFileNames',
    ]) {
      expect(tsconfig.compilerOptions).not.toHaveProperty(name);
    }
    // `ts-node.files` is the one kept extra outside compilerOptions: nodemon needs it to load
    // src/common/express.d.ts (recorded in lectures.md).
    expect(tsconfig['ts-node']).toEqual({ files: true });
    expect(read('_bmad-output/initiative-movie-reviews-api/lectures.md')).toContain('`ts-node`');
  });
});

describe('eslint.config.mjs (E01-REQ-51, E01-REQ-52)', () => {
  const config = read('eslint.config.mjs');

  test('gives the code the Node globals', () => {
    expect(config).toContain("import globals from 'globals'");
    expect(config).toContain('globals: globals.node');
  });

  test('does not force `import type`', () => {
    expect(config).not.toContain('consistent-type-imports');
  });
});

describe('env files (E01-REQ-54, E01-REQ-55, E01-REQ-57, E01-REQ-58)', () => {
  const example = dotenv.parse(read('.env.example'));
  const testEnv = dotenv.parse(read('.env.test'));
  const names = [
    'MONGO_URI',
    'ACCESS_TOKEN_SECRET',
    'REFRESH_TOKEN_SECRET',
    'PORT',
    'TOKEN_EXPIRATION',
    'REFRESH_TOKEN_EXPIRATION',
  ];

  test.each(names)('.env.example and .env.test both name %s', (name) => {
    expect(example).toHaveProperty(name);
    expect(testEnv).toHaveProperty(name);
  });

  test('.env.example also names the seed admin', () => {
    expect(example.ADMIN_EMAIL).toBeDefined();
    expect(example.ADMIN_PASSWORD).toBeDefined();
  });

  test.each(['MONGODB_URI', 'TOKEN_SECRET', 'BCRYPT_ROUNDS', 'NODE_ENV'])(
    'neither file names the old %s',
    (name) => {
      expect(example).not.toHaveProperty(name);
      expect(testEnv).not.toHaveProperty(name);
    },
  );

  test('.env.test holds test values only: a local test database and hex secrets', () => {
    expect(testEnv.MONGO_URI).toBe('mongodb://localhost:27017/movie-reviews-test');
    expect(testEnv.PORT).toBe('3001');
    expect(testEnv.TOKEN_EXPIRATION).toBe('15m');
    expect(testEnv.REFRESH_TOKEN_EXPIRATION).toBe('7d');
    expect(testEnv.ACCESS_TOKEN_SECRET).toMatch(/^[0-9a-f]{128}$/); // openssl rand -hex 64
    expect(testEnv.REFRESH_TOKEN_SECRET).toMatch(/^[0-9a-f]{128}$/);
    expect(testEnv.ACCESS_TOKEN_SECRET).not.toBe(testEnv.REFRESH_TOKEN_SECRET);
  });

  test('.env.example holds placeholders for the secrets and the lecture defaults', () => {
    expect(example.MONGO_URI).toBe('mongodb://localhost:27017/movie-reviews');
    expect(example.ACCESS_TOKEN_SECRET).toMatch(/^replace-with/);
    expect(example.REFRESH_TOKEN_SECRET).toMatch(/^replace-with/);
    expect(example.PORT).toBe('3000');
    expect(example.TOKEN_EXPIRATION).toBe('15m');
    expect(example.REFRESH_TOKEN_EXPIRATION).toBe('7d');
  });

  test('the old .testenv file is gone', () => {
    expect(existsSync(join(root, '.testenv'))).toBe(false);
  });
});

describe('environment read in place (E01-REQ-59)', () => {
  const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.startsWith('tests'))
    .map((file) => ({ file, text: read(join('src', file)) }));

  test('has no config module', () => {
    expect(existsSync(join(root, 'src', 'config'))).toBe(false);
    for (const { file, text } of sources) {
      expect({ file, imports: /config\/env/.test(text) }).toEqual({ file, imports: false });
    }
  });

  test('calls dotenv.config({ quiet: true }) at the start of the app module', () => {
    expect(read('src/app.ts')).toMatch(
      /^import dotenv from 'dotenv';\n\ndotenv\.config\(\{ quiet: true \}\);/,
    );
  });

  test('reads process.env where a value is used', () => {
    expect(read('src/app.ts')).toContain('process.env.MONGO_URI');
    expect(read('src/server.ts')).toContain('process.env.PORT');
    const tokens = read('src/services/token_service.ts');
    for (const name of [
      'ACCESS_TOKEN_SECRET',
      'REFRESH_TOKEN_SECRET',
      'TOKEN_EXPIRATION',
      'REFRESH_TOKEN_EXPIRATION',
    ]) {
      expect(tokens).toContain(`process.env.${name}`);
    }
  });
});

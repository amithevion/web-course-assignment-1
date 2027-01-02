import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import dotenv from 'dotenv';

const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json')) as {
  main: string;
  author: string;
  license: string;
  engines: { node: string };
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  overrides: Record<string, string>;
};

describe('package.json (E01-REQ-46, E01-REQ-47, E01-REQ-48, E01-REQ-62)', () => {
  test('has the npm init fields main, author and license', () => {
    expect(pkg.main).toBe('dist/src/server.js');
    expect(pkg.author).toBeTruthy();
    expect(pkg.license).toBe('ISC');
  });

  test('asks for the Node versions that the packages support, also in the lock and the README', () => {
    const lock = JSON.parse(read('package-lock.json')) as {
      packages: Record<string, { engines?: { node: string } }>;
    };
    expect(pkg.engines.node).toBe('^22.15.0 || >=24');
    expect(lock.packages['']!.engines).toEqual(pkg.engines);
    expect(read('README.md')).toContain(
      'You need Node.js 22.15 or a later 22, or Node.js 24 or newer,',
    );
  });

  test('has the lecture scripts, format:check, the two eval scripts and reanalyze', () => {
    expect(pkg.scripts).toEqual({
      devstart: 'nodemon ./src/server.ts',
      start: 'tsc && node dist/src/server.js',
      lint: 'eslint .',
      format: 'prettier --write .',
      'format:check': 'prettier --check .',
      typecheck: 'tsc --noEmit',
      seed: 'ts-node scripts/seed.ts',
      eval: 'ts-node eval/run_eval.ts',
      'eval:reasons': 'ts-node eval/run_reasons.ts',
      reanalyze: 'ts-node scripts/reanalyze.ts',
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

  // DeepEval's trace exporter asks for exactly 8.0.0, which has a critical advisory.
  test('overrides the protobufjs release with a critical advisory', () => {
    expect(pkg.overrides).toEqual({ 'protobufjs@8.0.0': '^8.0.2' });
    const lock = JSON.parse(read('package-lock.json')) as {
      packages: Record<string, { version: string }>;
    };
    const versions = Object.entries(lock.packages)
      .filter(([name]) => name.endsWith('node_modules/protobufjs'))
      .map(([, { version }]) => version);
    expect(versions).not.toContain('8.0.0');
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
    // `eval` is here so that typecheck also covers the evaluation.
    expect(tsconfig.include).toEqual(['src', 'scripts', 'eval']);
  });

  test('adds only the options that TypeScript 6 needs', () => {
    const lectureOptions = ['module', 'esModuleInterop', 'target', 'sourceMap', 'outDir', 'strict'];
    const extras = Object.keys(tsconfig.compilerOptions)
      .filter((name) => !lectureOptions.includes(name))
      .sort();
    expect(extras).toEqual(['lib', 'rootDir', 'types']);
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
    expect(tsconfig['ts-node']).toEqual({ files: true });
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
    'REVIEW_ANALYZER',
  ];

  test.each(names)('.env.example and .env.test both name %s', (name) => {
    expect(example).toHaveProperty(name);
    expect(testEnv).toHaveProperty(name);
  });

  test('.env.example also names the seed admin', () => {
    expect(example.ADMIN_EMAIL).toBeDefined();
    expect(example.ADMIN_PASSWORD).toBeDefined();
  });

  test('.env.example names the analysis settings with their defaults', () => {
    expect(example).toMatchObject({
      REVIEW_ANALYZER: 'llm-improved',
      LLM_PROVIDER: 'ollama',
      OLLAMA_BASE_URL: 'http://127.0.0.1:11434',
      OLLAMA_MODEL: 'llama3.1:8b',
      LLM_TIMEOUT_MS: '240000',
    });
  });

  test.each(['MONGODB_URI', 'TOKEN_SECRET', 'BCRYPT_ROUNDS', 'NODE_ENV'])(
    'neither file names the old %s',
    (name) => {
      expect(example).not.toHaveProperty(name);
      expect(testEnv).not.toHaveProperty(name);
    },
  );

  test('.env.example shows the tracing settings commented out, so that tracing is off', () => {
    const text = read('.env.example');
    for (const name of ['LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY', 'LANGFUSE_BASE_URL']) {
      expect(example).not.toHaveProperty(name);
      expect(text).toMatch(new RegExp(`^# ${name}=`, 'm'));
      expect(testEnv).not.toHaveProperty(name);
    }
    expect(text).toContain('never the text of a review');
  });

  test('.env.test holds test values only: a local test database and hex secrets', () => {
    expect(testEnv.MONGO_URI).toBe('mongodb://localhost:27017/movie-reviews-test');
    expect(testEnv.PORT).toBe('3001');
    expect(testEnv.TOKEN_EXPIRATION).toBe('15m');
    expect(testEnv.REFRESH_TOKEN_EXPIRATION).toBe('7d');
    // The rules need no model, so the tests run without Ollama (INV-4).
    expect(testEnv.REVIEW_ANALYZER).toBe('rules');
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

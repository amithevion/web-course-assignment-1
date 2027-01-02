import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import jestConfig from '../../../jest.config';

describe('Jest configuration', () => {
  test('holds only the lecture keys, slowTestThreshold and coverageThreshold', () => {
    expect(Object.keys(jestConfig).sort()).toEqual(
      [
        'preset',
        'roots',
        'setupFiles',
        'slowTestThreshold',
        'coverageThreshold',
        'testEnvironment',
        'testMatch',
        'testTimeout',
      ].sort(),
    );
  });

  test('uses ts-jest in a node environment under src', () => {
    expect(jestConfig.preset).toBe('ts-jest');
    expect(jestConfig.testEnvironment).toBe('node');
    expect(jestConfig.roots).toEqual(['<rootDir>/src/']);
  });

  test('matches spec and test files and allows 10 seconds per test', () => {
    expect(jestConfig.testMatch).toEqual(['**/?(*.)+(spec|test).ts']);
    expect(jestConfig.testTimeout).toBe(10000);
  });

  test('reports a test file as slow only after 30 seconds', () => {
    expect(jestConfig.slowTestThreshold).toBe(30);
    expect(jestConfig.coverageThreshold).toEqual({
      global: { lines: 90, statements: 90, branches: 90, functions: 90 },
    });
  });

  test('runs the root jest.setup.ts before every test file', () => {
    expect(jestConfig.setupFiles).toEqual(['./jest.setup.ts']);
  });

  test('has no global setup, no worker limit and no in-memory MongoDB', () => {
    expect(jestConfig).not.toHaveProperty('globalSetup');
    expect(jestConfig).not.toHaveProperty('globalTeardown');
    expect(jestConfig).not.toHaveProperty('maxWorkers');
  });
});

describe('jest.setup.ts', () => {
  const values = dotenv.parse(readFileSync(join(process.cwd(), '.env.test')));

  test('loads every value of .env.test into process.env', () => {
    for (const [name, value] of Object.entries(values)) {
      expect(process.env[name]).toBe(value);
    }
  });

  test('points MONGO_URI at the movie-reviews-test database', () => {
    expect(process.env.MONGO_URI).toMatch(/\/movie-reviews-test$/);
  });

  test('salts passwords with cost 4 whatever cost the app asks for', async () => {
    expect(bcrypt.getRounds(await bcrypt.hash('Secret123', await bcrypt.genSalt(10)))).toBe(4);
  });

  test('keeps the tracing keys of a developer out, of the shell and of .env', () => {
    for (const name of ['LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY', 'LANGFUSE_BASE_URL']) {
      // Blank and not deleted: dotenv, which the app calls, does not replace a value.
      expect(process.env[name]).toBe('');
    }
  });

  test('has a dotenv.config call for .env.test', () => {
    const source = readFileSync(join(process.cwd(), 'jest.setup.ts'), 'utf8');
    expect(source).toContain("dotenv.config({ path: '.env.test', quiet: true })");
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import dotenv from 'dotenv';
import jestConfig from '../../../jest.config';

// E01-REQ-50 and E01-REQ-51: the Jest config holds the lecture keys only, and the root
// `jest.setup.ts` puts the values of `.env.test` into the environment of every test file.

describe('Jest configuration', () => {
  it('holds only the lecture keys', () => {
    expect(Object.keys(jestConfig).sort()).toEqual(
      ['preset', 'roots', 'setupFiles', 'testEnvironment', 'testMatch', 'testTimeout'].sort(),
    );
  });

  it('uses ts-jest in a node environment under src', () => {
    expect(jestConfig.preset).toBe('ts-jest');
    expect(jestConfig.testEnvironment).toBe('node');
    expect(jestConfig.roots).toEqual(['<rootDir>/src/']);
  });

  it('matches spec and test files and allows 10 seconds per test', () => {
    expect(jestConfig.testMatch).toEqual(['**/?(*.)+(spec|test).ts']);
    expect(jestConfig.testTimeout).toBe(10000);
  });

  it('runs the root jest.setup.ts before every test file', () => {
    expect(jestConfig.setupFiles).toEqual(['./jest.setup.ts']);
  });

  it('has no global setup, no worker limit and no in-memory MongoDB', () => {
    expect(jestConfig).not.toHaveProperty('globalSetup');
    expect(jestConfig).not.toHaveProperty('globalTeardown');
    expect(jestConfig).not.toHaveProperty('maxWorkers');
  });
});

describe('jest.setup.ts', () => {
  const values = dotenv.parse(readFileSync(join(process.cwd(), '.env.test')));

  it('loads every value of .env.test into process.env', () => {
    for (const [name, value] of Object.entries(values)) {
      expect(process.env[name]).toBe(value);
    }
  });

  it('points MONGO_URI at the movie-reviews-test database', () => {
    expect(process.env.MONGO_URI).toMatch(/\/movie-reviews-test$/);
  });

  it('is a dotenv.config call for .env.test', () => {
    const source = readFileSync(join(process.cwd(), 'jest.setup.ts'), 'utf8');
    expect(source).toContain("dotenv.config({ path: '.env.test', quiet: true })");
  });
});

import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/?(*.)+(test).ts'],
  testTimeout: 10000,
  // Every test file shares one in-memory MongoDB and one database, and each cleans it, so the
  // files must not run at the same time: plain `npx jest` is safe, not only `--runInBand`.
  maxWorkers: 1,
  // Forces NODE_ENV=test in each worker before the config module reads its env file.
  setupFiles: ['<rootDir>/src/tests/helpers/env_setup.ts'],
  // One in-memory MongoDB for the whole run; the environment is set before any test file loads.
  globalSetup: '<rootDir>/src/tests/helpers/global_setup.ts',
  globalTeardown: '<rootDir>/src/tests/helpers/global_teardown.ts',
  collectCoverageFrom: ['src/**/*.ts', '!src/tests/**', '!src/server.ts', '!src/**/*.d.ts'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'text-summary', 'lcov'],
};

export default config;

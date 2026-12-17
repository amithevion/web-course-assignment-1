import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/?(*.)+(test).ts'],
  testTimeout: 10000,
  // One in-memory MongoDB for the whole run; the environment is set before any test file loads.
  globalSetup: '<rootDir>/src/tests/helpers/global_setup.ts',
  globalTeardown: '<rootDir>/src/tests/helpers/global_teardown.ts',
  collectCoverageFrom: ['src/**/*.ts', '!src/tests/**', '!src/server.ts', '!src/**/*.d.ts'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'text-summary', 'lcov'],
};

export default config;

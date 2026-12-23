/** @type {import('ts-jest').JestConfigWithTsJest} */
export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/'],
  setupFiles: ['./jest.setup.ts'],
  testMatch: ['**/?(*.)+(spec|test).ts'],
  testTimeout: 10000,
  slowTestThreshold: 30,
};

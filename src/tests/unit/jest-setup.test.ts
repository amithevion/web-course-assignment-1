import jestConfig from '../../../jest.config';
import type * as GlobalSetupModule from '../helpers/global_setup';
import type * as TestEnvModule from '../helpers/test_env';

// Story 1.5 review follow-ups 1 and 2: `npx jest` alone must pass (one worker, because every test
// file shares one in-memory MongoDB), and a shell NODE_ENV must not change which env file loads.

describe('Jest configuration', () => {
  it('runs one worker, so plain `npx jest` shares the in-memory database safely', () => {
    expect(jestConfig.maxWorkers).toBe(1);
  });

  it('loads the NODE_ENV setup file before every test file', () => {
    expect(jestConfig.setupFiles).toEqual(['<rootDir>/src/tests/helpers/env_setup.ts']);
  });
});

describe('NODE_ENV is forced to test', () => {
  const original = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = original;
    jest.resetModules();
  });

  it('by forceTestEnv()', () => {
    const { forceTestEnv } = jest.requireActual<typeof TestEnvModule>('../helpers/test_env');
    process.env.NODE_ENV = 'production';
    forceTestEnv();
    expect(process.env.NODE_ENV).toBe('test');
  });

  it('by the setup file, whatever the shell exported', () => {
    process.env.NODE_ENV = 'production';
    jest.isolateModules(() => {
      jest.requireActual('../helpers/env_setup');
    });
    expect(process.env.NODE_ENV).toBe('test');
  });

  it('by the global setup, before it starts MongoDB', async () => {
    const stop = jest.fn();
    jest.doMock('mongodb-memory-server', () => ({
      MongoMemoryServer: {
        create: async () => {
          // The env must already be right when the server is created.
          expect(process.env.NODE_ENV).toBe('test');
          return { getUri: () => 'mongodb://127.0.0.1:1/fake', stop };
        },
      },
    }));
    const savedUri = process.env.MONGODB_URI;
    const globals = globalThis as { __MONGOD__?: unknown };
    const savedServer = globals.__MONGOD__;
    process.env.NODE_ENV = 'development';
    try {
      const setup = jest.requireActual<typeof GlobalSetupModule>('../helpers/global_setup');
      await setup.default();
      expect(process.env.NODE_ENV).toBe('test');
      expect(process.env.MONGODB_URI).toBe('mongodb://127.0.0.1:1/fake');
    } finally {
      process.env.MONGODB_URI = savedUri;
      globals.__MONGOD__ = savedServer;
      jest.dontMock('mongodb-memory-server');
    }
  });
});

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import dotenv from 'dotenv';
import { envFileFor, loadConfig, loadEnvFile, parseEnv } from '../../config/env';

const valid = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
  TOKEN_SECRET: 'x'.repeat(32),
  REFRESH_TOKEN_SECRET: 'y'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults for optional keys', () => {
    const config = parseEnv(valid);
    expect(config.PORT).toBe(3000);
    expect(config.TOKEN_EXPIRATION).toBe('15m');
    expect(config.REFRESH_TOKEN_EXPIRATION).toBe('7d');
    expect(config.BCRYPT_ROUNDS).toBe(10);
    expect(config.NODE_ENV).toBe('development');
    expect(config.ADMIN_EMAIL).toBeUndefined();
    expect(config.ADMIN_PASSWORD).toBeUndefined();
  });

  it('coerces numbers and accepts the optional admin keys', () => {
    const config = parseEnv({
      ...valid,
      PORT: '8080',
      BCRYPT_ROUNDS: '4',
      TOKEN_EXPIRATION: '2h',
      REFRESH_TOKEN_EXPIRATION: '30d',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'Secret123',
    });
    expect(config.PORT).toBe(8080);
    expect(config.BCRYPT_ROUNDS).toBe(4);
    expect(config.TOKEN_EXPIRATION).toBe('2h');
    expect(config.REFRESH_TOKEN_EXPIRATION).toBe('30d');
    expect(config.ADMIN_EMAIL).toBe('admin@example.com');
  });

  it('treats empty ADMIN_EMAIL= and ADMIN_PASSWORD= as unset', () => {
    const config = parseEnv({ ...valid, ADMIN_EMAIL: '', ADMIN_PASSWORD: '' });
    expect(config.ADMIN_EMAIL).toBeUndefined();
    expect(config.ADMIN_PASSWORD).toBeUndefined();
  });

  it.each(['TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'])(
    'throws naming %s when it is missing',
    (name) => {
      expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(new RegExp(name));
    },
  );

  it.each(['TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'])(
    'throws naming %s when it is shorter than 32 characters',
    (name) => {
      expect(() => parseEnv({ ...valid, [name]: 'short' })).toThrow(new RegExp(name));
    },
  );

  it('throws naming REFRESH_TOKEN_SECRET when it equals TOKEN_SECRET', () => {
    // Different secrets keep an access token from passing as a refresh token and back.
    expect(() => parseEnv({ ...valid, REFRESH_TOKEN_SECRET: valid.TOKEN_SECRET })).toThrow(
      /REFRESH_TOKEN_SECRET.*different/,
    );
  });

  it('no longer reads JWT_SECRET or JWT_EXPIRES_IN', () => {
    const config = parseEnv({ ...valid, JWT_SECRET: 'z'.repeat(32), JWT_EXPIRES_IN: '9d' });
    expect(config).not.toHaveProperty('JWT_SECRET');
    expect(config).not.toHaveProperty('JWT_EXPIRES_IN');
    expect(() => parseEnv({ MONGODB_URI: valid.MONGODB_URI, JWT_SECRET: 'z'.repeat(32) })).toThrow(
      /TOKEN_SECRET/,
    );
  });

  it('throws naming MONGODB_URI when it is missing', () => {
    expect(() =>
      parseEnv({
        TOKEN_SECRET: valid.TOKEN_SECRET,
        REFRESH_TOKEN_SECRET: valid.REFRESH_TOKEN_SECRET,
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it('names every invalid variable', () => {
    expect(() => parseEnv({ ...valid, PORT: 'abc', BCRYPT_ROUNDS: '0' })).toThrow(
      /PORT.*BCRYPT_ROUNDS|BCRYPT_ROUNDS.*PORT/s,
    );
  });

  it.each(['TOKEN_EXPIRATION', 'REFRESH_TOKEN_EXPIRATION'])('rejects a malformed %s', (name) => {
    expect(() => parseEnv({ ...valid, [name]: 'soon' })).toThrow(new RegExp(name));
  });

  it('rejects an invalid ADMIN_EMAIL', () => {
    expect(() => parseEnv({ ...valid, ADMIN_EMAIL: 'nope' })).toThrow(/ADMIN_EMAIL/);
  });
});

describe('loadConfig', () => {
  it('returns the parsed config when valid', () => {
    const exit = jest.fn() as unknown as (code: number) => never;
    expect(loadConfig(valid, exit).PORT).toBe(3000);
    expect(exit).not.toHaveBeenCalled();
  });

  it('prints a message naming the variable and exits 1 when invalid', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const exit = jest.fn(() => {
      throw new Error('exit');
    }) as unknown as (code: number) => never;
    expect(() => loadConfig({ MONGODB_URI: valid.MONGODB_URI }, exit)).toThrow('exit');
    expect(exit).toHaveBeenCalledWith(1);
    expect(String(error.mock.calls[0]?.[0])).toContain('TOKEN_SECRET');
    error.mockRestore();
  });
});

describe('env file (E01-REQ-30)', () => {
  it('reads .testenv when NODE_ENV is test and .env otherwise', () => {
    expect(envFileFor('test')).toBe('.testenv');
    for (const nodeEnv of ['development', 'production', undefined]) {
      expect(envFileFor(nodeEnv)).toBe('.env');
    }
  });

  describe('loadEnvFile', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'env-file-'));
      writeFileSync(join(dir, '.env'), 'LECTURE_TEST_FROM_ENV=dotenv\nLECTURE_TEST_KEPT=file\n');
      writeFileSync(join(dir, '.testenv'), 'LECTURE_TEST_FROM_TESTENV=testenv\n');
      jest.spyOn(process, 'cwd').mockReturnValue(dir);
    });
    afterEach(() => {
      jest.restoreAllMocks();
      rmSync(dir, { recursive: true, force: true });
      for (const key of ['FROM_ENV', 'FROM_TESTENV', 'KEPT'])
        delete process.env[`LECTURE_TEST_${key}`];
    });

    it('loads .testenv, and not .env, for NODE_ENV=test', () => {
      loadEnvFile('test');
      expect(process.env.LECTURE_TEST_FROM_TESTENV).toBe('testenv');
      expect(process.env.LECTURE_TEST_FROM_ENV).toBeUndefined();
    });

    it('loads .env, and not .testenv, for any other NODE_ENV', () => {
      loadEnvFile('development');
      expect(process.env.LECTURE_TEST_FROM_ENV).toBe('dotenv');
      expect(process.env.LECTURE_TEST_FROM_TESTENV).toBeUndefined();
    });

    it('never overrides a variable that is already set', () => {
      process.env.LECTURE_TEST_KEPT = 'shell';
      loadEnvFile('development');
      expect(process.env.LECTURE_TEST_KEPT).toBe('shell');
    });
  });

  it('the committed .testenv is a valid configuration with test values only', () => {
    const values = dotenv.parse(readFileSync(join(process.cwd(), '.testenv')));
    const config = parseEnv(values);
    expect(config.NODE_ENV).toBe('test');
    expect(config.BCRYPT_ROUNDS).toBe(4);
    expect(values.MONGODB_URI).toContain('127.0.0.1');
    expect(values.TOKEN_SECRET).toMatch(/^[0-9a-f]{128}$/); // openssl rand -hex 64
    expect(values.REFRESH_TOKEN_SECRET).toMatch(/^[0-9a-f]{128}$/);
    expect(values.TOKEN_SECRET).not.toBe(values.REFRESH_TOKEN_SECRET);
  });

  it('.env.example names the four token variables and keeps placeholders only', () => {
    const values = dotenv.parse(readFileSync(join(process.cwd(), '.env.example')));
    for (const name of [
      'TOKEN_SECRET',
      'TOKEN_EXPIRATION',
      'REFRESH_TOKEN_SECRET',
      'REFRESH_TOKEN_EXPIRATION',
    ]) {
      expect(values).toHaveProperty(name);
    }
    expect(values).not.toHaveProperty('JWT_SECRET');
    expect(values).not.toHaveProperty('JWT_EXPIRES_IN');
    expect(values.TOKEN_SECRET).toMatch(/^replace-with/);
    expect(values.REFRESH_TOKEN_SECRET).toMatch(/^replace-with/);
    expect(values.TOKEN_EXPIRATION).toBe('15m');
    expect(values.REFRESH_TOKEN_EXPIRATION).toBe('7d');
  });

  it('the config module loaded .testenv under Jest', () => {
    expect(process.env.NODE_ENV).toBe('test');
    expect(process.env.BCRYPT_ROUNDS).toBe('4');
  });
});

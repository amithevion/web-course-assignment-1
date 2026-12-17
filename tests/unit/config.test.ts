import { describe, expect, it, vi } from 'vitest';
import { loadConfig, parseEnv } from '../../src/config/env.js';

const valid = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
  JWT_SECRET: 'x'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults for optional keys', () => {
    const config = parseEnv(valid);
    expect(config.PORT).toBe(3000);
    expect(config.JWT_EXPIRES_IN).toBe('1d');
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
      JWT_EXPIRES_IN: '2h',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'Secret123',
    });
    expect(config.PORT).toBe(8080);
    expect(config.BCRYPT_ROUNDS).toBe(4);
    expect(config.JWT_EXPIRES_IN).toBe('2h');
    expect(config.ADMIN_EMAIL).toBe('admin@example.com');
  });

  it('treats empty ADMIN_EMAIL= and ADMIN_PASSWORD= as unset', () => {
    const config = parseEnv({ ...valid, ADMIN_EMAIL: '', ADMIN_PASSWORD: '' });
    expect(config.ADMIN_EMAIL).toBeUndefined();
    expect(config.ADMIN_PASSWORD).toBeUndefined();
  });

  it('throws naming JWT_SECRET when it is missing', () => {
    expect(() => parseEnv({ MONGODB_URI: valid.MONGODB_URI })).toThrow(/JWT_SECRET/);
  });

  it('throws naming JWT_SECRET when it is shorter than 32 characters', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('throws naming MONGODB_URI when it is missing', () => {
    expect(() => parseEnv({ JWT_SECRET: valid.JWT_SECRET })).toThrow(/MONGODB_URI/);
  });

  it('names every invalid variable', () => {
    expect(() => parseEnv({ ...valid, PORT: 'abc', BCRYPT_ROUNDS: '0' })).toThrow(
      /PORT.*BCRYPT_ROUNDS|BCRYPT_ROUNDS.*PORT/s,
    );
  });

  it('rejects a malformed JWT_EXPIRES_IN', () => {
    expect(() => parseEnv({ ...valid, JWT_EXPIRES_IN: 'soon' })).toThrow(/JWT_EXPIRES_IN/);
  });

  it('rejects an invalid ADMIN_EMAIL', () => {
    expect(() => parseEnv({ ...valid, ADMIN_EMAIL: 'nope' })).toThrow(/ADMIN_EMAIL/);
  });
});

describe('loadConfig', () => {
  it('returns the parsed config when valid', () => {
    const exit = vi.fn() as unknown as (code: number) => never;
    expect(loadConfig(valid, exit).PORT).toBe(3000);
    expect(exit).not.toHaveBeenCalled();
  });

  it('prints a message naming the variable and exits 1 when invalid', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exit = vi.fn(() => {
      throw new Error('exit');
    }) as unknown as (code: number) => never;
    expect(() => loadConfig({ MONGODB_URI: valid.MONGODB_URI }, exit)).toThrow('exit');
    expect(exit).toHaveBeenCalledWith(1);
    expect(String(error.mock.calls[0]?.[0])).toContain('JWT_SECRET');
    error.mockRestore();
  });
});

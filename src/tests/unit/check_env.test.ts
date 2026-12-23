import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { checkEnv } from '../../common/check_env';

const saved = { ...process.env };

afterEach(() => {
  process.env = { ...saved };
});

describe('checkEnv', () => {
  test('passes when every required variable is set', () => {
    expect(() => checkEnv()).not.toThrow();
  });

  test('names every variable that is missing or blank', () => {
    delete process.env.ACCESS_TOKEN_SECRET;
    process.env.REFRESH_TOKEN_EXPIRATION = '  ';
    expect(() => checkEnv()).toThrow(
      'Missing environment variables: ACCESS_TOKEN_SECRET, REFRESH_TOKEN_EXPIRATION. See .env.example.',
    );
  });

  test('refuses the example secrets of .env.example', () => {
    const example = dotenv.parse(readFileSync('.env.example'));
    process.env.ACCESS_TOKEN_SECRET = example.ACCESS_TOKEN_SECRET;
    expect(() => checkEnv()).toThrow('Replace the example value of ACCESS_TOKEN_SECRET in .env.');
    process.env.REFRESH_TOKEN_SECRET = example.REFRESH_TOKEN_SECRET;
    expect(() => checkEnv()).toThrow(
      'Replace the example value of ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET in .env.',
    );
  });

  test('refuses one secret for both kinds of token', () => {
    process.env.REFRESH_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET;
    expect(() => checkEnv()).toThrow(
      'ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different.',
    );
  });

  test('does not require PORT or the admin account of the seed', () => {
    delete process.env.PORT;
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    expect(() => checkEnv()).not.toThrow();
  });
});

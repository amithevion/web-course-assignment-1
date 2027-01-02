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

describe('checkEnv on the analysis settings (E05-REQ-05)', () => {
  const settings = ['REVIEW_ANALYZER', 'LLM_PROVIDER', 'LLM_TIMEOUT_MS'];

  test('does not require them, so an older .env keeps working', () => {
    for (const name of settings) delete process.env[name];
    expect(() => checkEnv()).not.toThrow();
    for (const name of settings) process.env[name] = ' ';
    expect(() => checkEnv()).not.toThrow();
  });

  test.each([
    ['REVIEW_ANALYZER', 'rules'],
    ['REVIEW_ANALYZER', 'llm-basic'],
    ['REVIEW_ANALYZER', 'llm-improved'],
    ['LLM_PROVIDER', 'ollama'],
    ['LLM_TIMEOUT_MS', '1'],
    ['LLM_TIMEOUT_MS', '2147483647'],
  ])('accepts %s=%s', (name, value) => {
    process.env[name] = value;
    expect(() => checkEnv()).not.toThrow();
  });

  const timeoutMessage = 'LLM_TIMEOUT_MS must be a whole number from 1 to 2147483647.';

  test.each([
    [
      'REVIEW_ANALYZER',
      'banana',
      'REVIEW_ANALYZER must be one of: rules, llm-basic, llm-improved.',
    ],
    ['LLM_PROVIDER', 'openai', 'LLM_PROVIDER must be one of: ollama.'],
    ['LLM_TIMEOUT_MS', 'soon', timeoutMessage],
    ['LLM_TIMEOUT_MS', '0', timeoutMessage],
    ['LLM_TIMEOUT_MS', '-5', timeoutMessage],
    ['LLM_TIMEOUT_MS', '1.5', timeoutMessage],
    // Node fires a longer timer at once.
    ['LLM_TIMEOUT_MS', '2147483648', timeoutMessage],
  ])('refuses %s=%s and names the variable', (name, value, message) => {
    process.env[name] = value;
    expect(() => checkEnv()).toThrow(message);
  });
});

describe('checkEnv on the tracing settings', () => {
  const both = 'Set both LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY, or neither.';

  test.each(['LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY'])('refuses %s alone', (name) => {
    process.env[name] = 'a-key';
    expect(() => checkEnv()).toThrow(both);
  });

  test('accepts both keys, and neither', () => {
    expect(() => checkEnv()).not.toThrow();
    process.env.LANGFUSE_PUBLIC_KEY = 'pk-lf-test';
    process.env.LANGFUSE_SECRET_KEY = 'sk-lf-test';
    expect(() => checkEnv()).not.toThrow();
  });

  test.each(['', 'https://cloud.langfuse.com', 'http://localhost:3000/'])(
    'accepts the base URL "%s"',
    (url) => {
      process.env.LANGFUSE_BASE_URL = url;
      expect(() => checkEnv()).not.toThrow();
    },
  );

  test.each(['cloud.langfuse.com', 'ftp://cloud.langfuse.com', 'not an address'])(
    'refuses the base URL "%s"',
    (url) => {
      process.env.LANGFUSE_BASE_URL = url;
      expect(() => checkEnv()).toThrow('LANGFUSE_BASE_URL must be an http or https address.');
    },
  );
});

import { ANALYZERS } from '../contracts/analysis';

const REQUIRED_VARIABLES = [
  'MONGO_URI',
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'TOKEN_EXPIRATION',
  'REFRESH_TOKEN_EXPIRATION',
];

// How the secrets in .env.example start.
const PLACEHOLDER = 'replace-with';

const LLM_PROVIDERS = ['ollama'];
// Node fires a longer timer at once.
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

// The analysis settings are optional: unset or blank means the default.
function checkOneOf(name: string, allowed: readonly string[]): void {
  const value = process.env[name]?.trim();
  if (value && !allowed.includes(value)) {
    throw new Error(`${name} must be one of: ${allowed.join(', ')}.`);
  }
}

function checkTimeout(name: string): void {
  const value = process.env[name]?.trim();
  if (!value) return;
  const milliseconds = Number(value);
  if (!Number.isInteger(milliseconds) || milliseconds < 1 || milliseconds > MAX_TIMEOUT_MS) {
    throw new Error(`${name} must be a whole number from 1 to ${MAX_TIMEOUT_MS}.`);
  }
}

// Tracing is off without the keys; one of them alone is a mistake.
function checkTracing(): void {
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const secretKey = process.env.LANGFUSE_SECRET_KEY?.trim();
  if (!publicKey !== !secretKey) {
    throw new Error('Set both LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY, or neither.');
  }
  const url = process.env.LANGFUSE_BASE_URL?.trim();
  if (url && !(URL.canParse(url) && ['http:', 'https:'].includes(new URL(url).protocol))) {
    throw new Error('LANGFUSE_BASE_URL must be an http or https address.');
  }
}

export function checkEnv(): void {
  const missing = REQUIRED_VARIABLES.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}. See .env.example.`);
  }
  const { ACCESS_TOKEN_SECRET, REFRESH_TOKEN_SECRET } = process.env;
  const placeholders = ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'].filter((name) =>
    (process.env[name] as string).startsWith(PLACEHOLDER),
  );
  if (placeholders.length > 0) {
    throw new Error(
      `Replace the example value of ${placeholders.join(' and ')} in .env. Generate one with: openssl rand -hex 64`,
    );
  }
  if (ACCESS_TOKEN_SECRET === REFRESH_TOKEN_SECRET) {
    throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different.');
  }
  checkOneOf('REVIEW_ANALYZER', ANALYZERS);
  checkOneOf('LLM_PROVIDER', LLM_PROVIDERS);
  checkTimeout('LLM_TIMEOUT_MS');
  checkTracing();
}

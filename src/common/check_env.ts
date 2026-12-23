const REQUIRED_VARIABLES = [
  'MONGO_URI',
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'TOKEN_EXPIRATION',
  'REFRESH_TOKEN_EXPIRATION',
];

// How the secrets in .env.example start.
const PLACEHOLDER = 'replace-with';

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
}

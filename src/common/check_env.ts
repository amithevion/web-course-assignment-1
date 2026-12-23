const REQUIRED_VARIABLES = [
  'MONGO_URI',
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'TOKEN_EXPIRATION',
  'REFRESH_TOKEN_EXPIRATION',
];

export function checkEnv(): void {
  const missing = REQUIRED_VARIABLES.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}. See .env.example.`);
  }
}

/**
 * Makes the run a test run whatever the shell exported: the config module reads `.testenv` only
 * when NODE_ENV is `test`, so `NODE_ENV=production npx jest` must not load `.env`.
 */
export function forceTestEnv(): void {
  process.env.NODE_ENV = 'test';
}

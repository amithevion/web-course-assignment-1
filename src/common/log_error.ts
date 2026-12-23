/**
 * Prints an error that a handler caught, so the person running the server can see the cause.
 * Silent under Jest, like `morgan` in `app.ts`: the tests cause errors on purpose.
 */
export function logError(error: unknown): void {
  if (process.env.NODE_ENV !== 'test') console.error(error);
}

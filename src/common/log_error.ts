export function logError(error: unknown): void {
  if (process.env.NODE_ENV !== 'test') console.error(error);
}

import type { Express } from 'express';
import request from 'supertest';

let app: Express | undefined;

/** Called by `setupTestDb()` once `appPromise` has resolved. */
export function useApp(instance: Express): void {
  app = instance;
}

/** supertest bound to the app that `appPromise` resolved with for this test file. */
export function api() {
  if (!app) throw new Error('api() needs setupTestDb() at the top of the test file.');
  return request(app);
}

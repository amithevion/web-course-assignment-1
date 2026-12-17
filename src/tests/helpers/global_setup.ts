import { MongoMemoryServer } from 'mongodb-memory-server';
import { forceTestEnv } from './test_env';

/**
 * Starts one in-memory MongoDB for the whole Jest run (INV-12: no external database). It forces
 * NODE_ENV to `test` and puts the server's URI into MONGODB_URI, replacing whatever the shell
 * exported for either; `.testenv` keeps only a placeholder for MONGODB_URI.
 */
export default async function globalSetup(): Promise<void> {
  forceTestEnv();
  const server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  (globalThis as { __MONGOD__?: MongoMemoryServer }).__MONGOD__ = server;
}

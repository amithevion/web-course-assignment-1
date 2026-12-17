import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Starts one in-memory MongoDB for the whole Jest run (INV-12: no external database). Its URI goes
 * into MONGODB_URI, which dotenv never overrides, so `.testenv` keeps only a placeholder.
 */
export default async function globalSetup(): Promise<void> {
  const server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  (globalThis as { __MONGOD__?: MongoMemoryServer }).__MONGOD__ = server;
}

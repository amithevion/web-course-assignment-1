import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, describe, expect, it } from 'vitest';
import { connectDb, disconnectDb, isDbConnected } from '../../src/db/connect.js';

let server: MongoMemoryServer | undefined;

afterAll(async () => {
  await mongoose.disconnect();
  await server?.stop();
});

describe('db connect', () => {
  it('connects, reports connected, and disconnects', async () => {
    server = await MongoMemoryServer.create();
    expect(isDbConnected()).toBe(false);
    await connectDb(server.getUri());
    expect(isDbConnected()).toBe(true);
    await disconnectDb();
    expect(isDbConnected()).toBe(false);
  });
});

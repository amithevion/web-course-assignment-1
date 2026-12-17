import mongoose from 'mongoose';
import { connectDb, disconnectDb, isDbConnected } from '../../db/connect';

afterAll(async () => {
  await mongoose.disconnect();
});

describe('db connect', () => {
  it('connects to MONGO_URI from .env.test, reports connected, and disconnects', async () => {
    expect(isDbConnected()).toBe(false);
    await connectDb(process.env.MONGO_URI as string);
    expect(isDbConnected()).toBe(true);
    expect(mongoose.connection.name).toBe('movie-reviews-test');
    await disconnectDb();
    expect(isDbConnected()).toBe(false);
  });
});

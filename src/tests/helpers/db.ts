import mongoose from 'mongoose';
import appPromise from '../../app';
import { useApp } from './api';

/** Empties every collection (lecture: clean the database before and after tests). */
export async function clearDb(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/**
 * Waits for `appPromise`, which connects mongoose to the local MongoDB at `MONGO_URI`
 * (from `.env.test`) and resolves with the app, builds the declared indexes, and empties every collection before and
 * after each test (AD-9, INV-12). Call once at the top of a test file.
 */
export function setupTestDb(): void {
  beforeAll(async () => {
    useApp(await appPromise);
    // Build declared indexes (unique email, unique movie, ...) so conflict tests are real.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    await clearDb();
  });

  beforeEach(clearDb);

  afterAll(async () => {
    await clearDb();
    await mongoose.connection.close();
  });
}

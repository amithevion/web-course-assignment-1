import mongoose from 'mongoose';
import { initApp } from '../../app';
import { disconnectDb } from '../../db/connect';
import { useApp } from './api';

/** Empties every collection (lecture: clean the database before and after tests). */
export async function clearDb(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/**
 * Builds the app with `initApp()`, which connects mongoose to the in-memory MongoDB that Jest's
 * global setup started, builds the declared indexes, and empties every collection before and
 * after each test (AD-9, INV-12). Call once at the top of a test file.
 */
export function setupTestDb(): void {
  beforeAll(async () => {
    useApp(await initApp());
    // Build declared indexes (unique email, unique movie, ...) so conflict tests are real.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    await clearDb();
  });

  beforeEach(clearDb);

  afterAll(async () => {
    await clearDb();
    await disconnectDb();
  });
}

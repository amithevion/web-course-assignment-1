import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../../db/connect';

/** Empties every collection (lecture: clean the database before and after tests). */
export async function clearDb(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/**
 * Connects mongoose to the in-memory MongoDB that Jest's global setup started, builds the
 * declared indexes, and empties every collection before and after each test (AD-9, INV-12).
 * Call once at the top of a test file.
 */
export function setupTestDb(): void {
  beforeAll(async () => {
    await connectDb(process.env.MONGODB_URI!);
    // Build declared indexes (unique email, unique movie, ...) so conflict tests are real.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  });

  beforeEach(clearDb);

  afterAll(async () => {
    await clearDb();
    await disconnectDb();
  });
}

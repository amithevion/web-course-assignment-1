import os from 'node:os';
import mongoose from 'mongoose';

/**
 * Connects mongoose to MongoDB; fails fast when the server cannot be reached.
 *
 * `runtimeAdapters` hands the driver the `os` module up front. Without it the driver loads `os`
 * with a dynamic `import()`, which Jest's sandbox refuses; the handshake then goes out without
 * client metadata and the server rejects the connection.
 */
export async function connectDb(uri: string): Promise<typeof mongoose> {
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, runtimeAdapters: { os } });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

/** True while mongoose holds an open connection (readyState 1). */
export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

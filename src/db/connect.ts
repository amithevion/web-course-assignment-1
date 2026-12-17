import mongoose from 'mongoose';

/** Connects mongoose to MongoDB; fails fast when the server cannot be reached. */
export async function connectDb(uri: string): Promise<typeof mongoose> {
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

/** True while mongoose holds an open connection (readyState 1). */
export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

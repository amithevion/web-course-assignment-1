import dotenv from 'dotenv';
import os from 'node:os';
import mongoose from 'mongoose';
import { createAnalyzer } from '../src/analyzers';
import { checkEnv } from '../src/common/check_env';
import { markForReanalysis } from '../src/services/analysis_service';

/** Marks the reviews that the version in REVIEW_ANALYZER has not analysed; the server does the rest. */
export async function main(): Promise<void> {
  dotenv.config({ quiet: true });
  checkEnv();
  const { name } = createAnalyzer();
  await mongoose.connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } });
  try {
    const count = await markForReanalysis(name);
    const [reviews, them] = count === 1 ? ['review is', 'it'] : ['reviews are', 'them'];
    console.log(
      `${count} ${reviews} marked for analysis by ${name}. A running server finds ${them} within 30 seconds.`,
    );
  } finally {
    await mongoose.connection.close();
  }
}

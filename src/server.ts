import { createApp } from './app';
import { config } from './config/env';
import { connectDb, disconnectDb } from './db/connect';

async function main(): Promise<void> {
  await connectDb(config.MONGODB_URI);
  const server = createApp().listen(config.PORT, () => {
    console.log(`Movie Reviews API listening on http://localhost:${config.PORT}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      void disconnectDb().then(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  console.error('Could not start the server:', error instanceof Error ? error.message : error);
  process.exit(1);
});

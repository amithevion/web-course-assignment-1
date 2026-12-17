import { createApp } from './app.js';
import { config } from './config/env.js';
import { connectDb, disconnectDb } from './db/connect.js';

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

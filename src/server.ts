import { initApp } from './app';
import { config } from './config/env';
import { disconnectDb } from './db/connect';

initApp()
  .then((app) => {
    const server = app.listen(config.PORT, () => {
      console.log(`Movie Reviews API listening on http://localhost:${config.PORT}`);
    });

    const shutdown = (): void => {
      server.close(() => {
        void disconnectDb().then(() => process.exit(0));
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })
  .catch((error: unknown) => {
    console.error('Could not start the server:', error instanceof Error ? error.message : error);
    process.exit(1);
  });

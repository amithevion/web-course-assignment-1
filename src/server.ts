import { initApp } from './app';
import { disconnectDb } from './db/connect';

const port = process.env.PORT || 3000;

initApp()
  .then((app) => {
    const server = app.listen(port, () => {
      console.log(`Movie Reviews API listening on http://localhost:${port}`);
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

import appPromise from './app';
import { startTracing } from './tracing';

const port = process.env.PORT || 3000;

appPromise.then((app) => {
  startTracing('server');
  app.listen(port, () => {
    console.log(`Movie Reviews server listening at http://localhost:${port}`);
  });
});

import { createAnalyzer } from './analyzers';
import appPromise from './app';
import { start } from './services/analysis_queue';
import { startTracing } from './tracing';

const port = process.env.PORT || 3000;

appPromise.then((app) => {
  startTracing('server');
  start(createAnalyzer());
  app.listen(port, () => {
    console.log(`Movie Reviews server listening at http://localhost:${port}`);
  });
});

// Run by tracing.test.ts in a process of its own: the exporter loads Node's http with a dynamic
// import, which Jest refuses.
import { createAnalyzer } from '../../analyzers';
import { AnalyzerName } from '../../contracts/analysis';
import { startTracing } from '../../tracing';

const [names, text, limitMs] = process.argv.slice(2) as [string, string, string?];

async function main(): Promise<void> {
  const stop = startTracing('server');
  const started = performance.now();
  const outcomes = await Promise.all(
    names.split(',').map((name) =>
      createAnalyzer(name as AnalyzerName)
        .analyze(text)
        .catch((error: { code: string }) => ({ error: error.code })),
    ),
  );
  const analyzed = performance.now();
  await stop(limitMs ? Number(limitMs) : undefined);
  process.stdout.write(
    JSON.stringify({
      outcomes,
      analyzeMs: analyzed - started,
      stopMs: performance.now() - analyzed,
    }),
  );
}

void main();

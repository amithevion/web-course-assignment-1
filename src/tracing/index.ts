import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, SpanExporter, TracerProvider } from '@opentelemetry/sdk-trace';

const DEFAULT_BASE_URL = 'https://cloud.langfuse.com';
/** For one request, and for the flush at the end. */
const TIME_LIMIT_MS = 5000;

/** Sends the spans that are left, and stops tracing. */
export type StopTracing = (limitMs?: number) => Promise<void>;

const notTracing: StopTracing = async () => undefined;

function createExporter(publicKey: string, secretKey: string): SpanExporter {
  const baseUrl = process.env.LANGFUSE_BASE_URL?.trim() || DEFAULT_BASE_URL;
  // The exporter would add these headers, which may hold the key of another backend.
  delete process.env.OTEL_EXPORTER_OTLP_HEADERS;
  delete process.env.OTEL_EXPORTER_OTLP_TRACES_HEADERS;
  const basic = Buffer.from(`${publicKey}:${secretKey}`).toString('base64');
  return new OTLPTraceExporter({
    url: `${baseUrl.replace(/\/+$/, '')}/api/public/otel/v1/traces`,
    headers: { Authorization: `Basic ${basic}`, 'x-langfuse-ingestion-version': '4' },
    timeoutMillis: TIME_LIMIT_MS,
    // Also while it still connects: an open socket would keep `npm run eval` from ending.
    httpAgentOptions: { keepAlive: true, timeout: TIME_LIMIT_MS },
  });
}

/** Does nothing without both keys of Langfuse. The settings must be loaded before. */
export function startTracing(environment: 'server' | 'evaluation'): StopTracing {
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const secretKey = process.env.LANGFUSE_SECRET_KEY?.trim();
  if (!publicKey || !secretKey) return notTracing;

  let exporter: SpanExporter;
  try {
    exporter = createExporter(publicKey, secretKey);
  } catch {
    // The message of the exporter holds the address, which may hold a password.
    console.warn('Tracing is off: LANGFUSE_BASE_URL is not an address.');
    return notTracing;
  }

  let warned = false;
  const warn = (why?: unknown) => {
    if (warned) return;
    warned = true;
    const because = why ? ` (${why})` : '';
    console.warn(
      `Tracing: Langfuse did not take the spans${because}. The analyses are not affected.`,
    );
  };
  const processor = new BatchSpanProcessor({
    exporter: {
      export: (spans, done) =>
        exporter.export(spans, (result) => {
          // 0 is success. The code is an HTTP status or a network error, never a key.
          if (result.code !== 0) warn((result.error as { code?: unknown } | undefined)?.code);
          done(result);
        }),
      shutdown: () => exporter.shutdown(),
    },
    exportTimeoutMillis: TIME_LIMIT_MS,
  });
  // On every span: Langfuse filters by the name and the environment of each.
  processor.onStart = (span) => {
    span.setAttributes({
      'langfuse.trace.name': 'review-analysis',
      'langfuse.environment': environment,
    });
  };
  const provider = new TracerProvider({
    // The default names the program by its path, which can hold a user name.
    resource: resourceFromAttributes({ 'service.name': 'movie-reviews-api' }),
    spanProcessors: [processor],
  });
  trace.setGlobalTracerProvider(provider);
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

  return async (limitMs = TIME_LIMIT_MS) => {
    let timer: NodeJS.Timeout | undefined;
    const tooLate = new Promise<void>((resolve) => {
      timer = setTimeout(() => resolve(warn('time limit')), limitMs);
    });
    await Promise.race([provider.shutdown().catch(() => warn()), tooLate]);
    clearTimeout(timer);
    trace.disable();
    context.disable();
  };
}

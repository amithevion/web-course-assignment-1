import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { AnalyzerName, ANALYZERS } from '../src/contracts/analysis';
import { VersionMetrics } from './types';

/** Every number of `VersionMetrics`, the nested ones with a dot. */
export type MetricName = {
  [K in keyof VersionMetrics]: VersionMetrics[K] extends number
    ? K
    : `${K}.${keyof VersionMetrics[K] & string}`;
}[keyof VersionMetrics];

// A Record, so that the typecheck fails when a metric is added and not named here.
export const METRIC_NAMES = Object.keys({
  validFirstTry: 0,
  validAfterRetry: 0,
  aspectAccuracy: 0,
  aspectMacroF1: 0,
  sentimentAccuracy: 0,
  quotesFound: 0,
  quoteOverlap: 0,
  'spoiler.precision': 0,
  'spoiler.recall': 0,
  'spoiler.f1': 0,
  'mismatch.precision': 0,
  'mismatch.recall': 0,
  'mismatch.f1': 0,
  latencyMedianMs: 0,
  latencyP95Ms: 0,
  promptTokensPerReview: 0,
  outputTokensPerReview: 0,
  stableCases: 0,
} satisfies Record<MetricName, 0>) as MetricName[];

export function metricValue(metrics: VersionMetrics, name: MetricName): number {
  const value = name
    .split('.')
    .reduce<unknown>((part, key) => (part as Record<string, unknown> | undefined)?.[key], metrics);
  return typeof value === 'number' ? value : NaN;
}

const limits = z
  .strictObject({ min: z.number().optional(), max: z.number().optional() })
  .refine(({ min, max }) => min !== undefined || max !== undefined, {
    error: 'A threshold needs a min or a max.',
  });

const thresholdsSchema = z.partialRecord(
  z.enum(ANALYZERS),
  z.partialRecord(z.enum(METRIC_NAMES), limits),
);

export type Thresholds = z.output<typeof thresholdsSchema>;

/** null without a file. An unknown version or metric throws: it must not pass unseen. */
export function loadThresholds(file: string): Thresholds | null {
  if (!existsSync(file)) return null;
  try {
    return thresholdsSchema.parse(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
  } catch (error) {
    const problem = error instanceof z.ZodError ? z.prettifyError(error) : (error as Error).message;
    throw new Error(`${file} is not valid:\n${problem}`, { cause: error });
  }
}

/**
 * Checks the versions that ran; a metric that is not a number fails. `unchecked` names the
 * versions that the file has no threshold for.
 */
export function checkGate(
  thresholds: Thresholds,
  ran: { name: AnalyzerName; metrics: VersionMetrics }[],
) {
  let checked = 0;
  const failures: string[] = [];
  const unchecked: AnalyzerName[] = [];
  for (const { name, metrics } of ran) {
    const limits = Object.entries(thresholds[name] ?? {});
    if (limits.length === 0) unchecked.push(name);
    for (const [metric, { min, max }] of limits) {
      checked += 1;
      const value = metricValue(metrics, metric as MetricName);
      const passes =
        !Number.isNaN(value) &&
        (min === undefined || value >= min) &&
        (max === undefined || value <= max);
      if (passes) continue;
      const allowed = [min !== undefined && `min ${min}`, max !== undefined && `max ${max}`];
      failures.push(
        `${name} ${metric} is ${value}, allowed: ${allowed.filter(Boolean).join(', ')}`,
      );
    }
  }
  return { checked, failures, unchecked };
}

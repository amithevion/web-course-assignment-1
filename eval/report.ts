import { MetricName, METRIC_NAMES, metricValue } from './gate';
import { CaseRun, LabelledReview, VersionMetrics } from './types';

export type Scorer = (cases: LabelledReview[], runs: CaseRun[]) => VersionMetrics;

export interface Summary {
  metrics: VersionMetrics;
  /** Each full pass on its own. */
  passMetrics: VersionMetrics[];
  /** The lowest and highest value over the passes. */
  range: Record<MetricName, [number, number]>;
}

export function summarize(
  score: Scorer,
  cases: LabelledReview[],
  runs: CaseRun[],
  passes: number,
): Summary {
  const metrics = score(cases, runs);
  const passMetrics = Array.from({ length: passes }, (_, at) =>
    score(
      cases,
      runs.filter(({ repeat }) => repeat === at + 1),
    ),
  );
  const range = Object.fromEntries(
    METRIC_NAMES.map((name) => {
      const values = passMetrics.map((pass) => metricValue(pass, name));
      return [name, [Math.min(...values), Math.max(...values)]];
    }),
  ) as Summary['range'];
  return { metrics, passMetrics, range };
}

const HEADERS = [
  'version',
  'valid',
  'aspects',
  'F1 range',
  'sent',
  'quotes',
  'spoiler',
  'mismatch',
  'sec',
  'tokens',
  'stable',
];

const LEGEND = [
  'valid: % on the first try/after the retry. aspects: accuracy/macro-F1 %.',
  'F1 range: macro-F1 over the passes. sent: sentiment accuracy %.',
  'quotes: % found/word overlap. spoiler, mismatch: precision/recall/F1 %.',
  'sec: median/p95. tokens: prompt/output per review. stable: stable cases.',
];

const percent = (share: number, digits = 0) => (share * 100).toFixed(digits);

function cells(name: string, { metrics, range }: Summary): string[] {
  const { spoiler, mismatch } = metrics;
  const prf = ({ precision, recall, f1 }: VersionMetrics['spoiler']) =>
    [precision, recall, f1].map((share) => percent(share)).join('/');
  return [
    name,
    `${percent(metrics.validFirstTry)}/${percent(metrics.validAfterRetry)}`,
    `${percent(metrics.aspectAccuracy, 1)}/${percent(metrics.aspectMacroF1, 1)}`,
    range.aspectMacroF1.map((share) => percent(share, 1)).join('-'),
    percent(metrics.sentimentAccuracy),
    `${percent(metrics.quotesFound)}/${percent(metrics.quoteOverlap)}`,
    prf(spoiler),
    prf(mismatch),
    `${(metrics.latencyMedianMs / 1000).toFixed(0)}/${(metrics.latencyP95Ms / 1000).toFixed(0)}`,
    `${metrics.promptTokensPerReview.toFixed(0)}/${metrics.outputTokensPerReview.toFixed(0)}`,
    String(Number(metrics.stableCases.toFixed(2))),
  ];
}

/** A Markdown table with aligned columns; narrow, so that it fits 120 columns of a terminal. */
export function formatTable(rows: { name: string; summary: Summary }[]): string {
  const body = rows.map(({ name, summary }) => cells(name, summary));
  const widths = HEADERS.map((header, column) =>
    Math.max(header.length, ...body.map((row) => row[column]!.length)),
  );
  const line = (row: string[]) =>
    `|${row.map((cell, column) => cell.padEnd(widths[column]!)).join(' |')} |`;
  const rule = widths.map((width) => '-'.repeat(width));
  return [line(HEADERS), line(rule), ...body.map(line), '', ...LEGEND].join('\n');
}

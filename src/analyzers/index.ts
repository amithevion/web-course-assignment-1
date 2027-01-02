import { AnalyzerName, ReviewAnalyzer } from '../contracts/analysis';
import { tracedAnalyzer } from '../tracing/spans';
import { createLlmAnalyzer, promptVersionOf } from './llm_analyzer';
import { createRulesAnalyzer } from './rules_analyzer';

const factories: Record<AnalyzerName, () => ReviewAnalyzer> = {
  rules: createRulesAnalyzer,
  'llm-basic': () => createLlmAnalyzer('llm-basic'),
  'llm-improved': () => createLlmAnalyzer('llm-improved'),
};

// checkEnv has refused any other value at startup.
const configuredName = () =>
  (process.env.REVIEW_ANALYZER?.trim() || 'llm-improved') as AnalyzerName;

/** Without a name, the version that REVIEW_ANALYZER selects. */
export function createAnalyzer(name: AnalyzerName = configuredName()): ReviewAnalyzer {
  const analyzer = factories[name]();
  return tracedAnalyzer(analyzer, promptVersionOf(analyzer));
}

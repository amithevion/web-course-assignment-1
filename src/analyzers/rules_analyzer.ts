import { ReviewAnalyzer } from '../contracts/analysis';
import { createStubAnalyzer } from './stub_analyzer';

export const createRulesAnalyzer = (): ReviewAnalyzer => createStubAnalyzer('rules');

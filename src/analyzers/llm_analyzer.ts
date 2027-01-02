import { AnalyzerName, ReviewAnalyzer } from '../contracts/analysis';
import { createStubAnalyzer } from './stub_analyzer';

export const createLlmAnalyzer = (name: Exclude<AnalyzerName, 'rules'>): ReviewAnalyzer =>
  createStubAnalyzer(name);

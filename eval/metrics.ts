import { CaseRun, LabelledReview, VersionMetrics } from './types';

export function score(_cases: LabelledReview[], _runs: CaseRun[]): VersionMetrics {
  throw new Error('score is not implemented yet.');
}

import { setReviewCascade } from '../contracts/registry';
import { reviewCascade } from './review_service';

export function registerHalfAPorts(): void {
  setReviewCascade(reviewCascade);
}

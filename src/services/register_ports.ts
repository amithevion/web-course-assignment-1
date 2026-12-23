import { setMovieRatings, setReviewCascade } from '../contracts/registry';
import { movieRatings } from './movie_service';
import { reviewCascade } from './review_service';

export function registerPorts(): void {
  setMovieRatings(movieRatings);
  setReviewCascade(reviewCascade);
}

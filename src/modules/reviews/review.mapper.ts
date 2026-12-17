import type { ReviewDto } from '../../contracts/dto.js';
import type { ReviewRecord } from './review.repository.js';

/** Maps a stored review to the public shape; copies fields one by one. */
export function toReviewDto(review: ReviewRecord): ReviewDto {
  return {
    id: review.id,
    movieId: review.movieId,
    user: { id: review.userId, name: review.userName },
    rating: review.rating,
    text: review.text,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}

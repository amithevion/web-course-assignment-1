import type { ReviewDto } from '../../contracts/dto.js';
import type { ReviewRecord } from './review.repository.js';

/** Maps a stored review and its author's name to the public shape; copies fields one by one. */
export function toReviewDto(review: ReviewRecord, userName: string): ReviewDto {
  return {
    id: review.id,
    movieId: review.movieId,
    user: { id: review.userId, name: userName },
    rating: review.rating,
    text: review.text,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}

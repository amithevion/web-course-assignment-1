import type { AuthUser } from '../../common/auth/auth-user.js';
import { assertOwnerOrAdmin } from '../../common/auth/assert-owner-or-admin.js';
import { NotFoundError } from '../../common/errors/index.js';
import { toPage } from '../../common/http/paging.js';
import type { Paging } from '../../common/http/paging.js';
import type { Page, ReviewDto } from '../../contracts/dto.js';
import type { MovieRatings } from '../../contracts/ports.js';
import { toReviewDto } from './review.mapper.js';
import type { ReviewRecord, ReviewRepository } from './review.repository.js';
import type { CreateReviewBody, UpdateReviewBody } from './review.schemas.js';

export const MOVIE_NOT_FOUND = 'Movie not found.';
export const REVIEW_NOT_FOUND = 'Review not found.';

export interface ReviewService {
  create(actor: AuthUser, movieId: string, input: CreateReviewBody): Promise<ReviewDto>;
  list(movieId: string, paging: Paging): Promise<Page<ReviewDto>>;
  get(id: string): Promise<ReviewDto>;
  update(actor: AuthUser, id: string, input: UpdateReviewBody): Promise<ReviewDto>;
  remove(actor: AuthUser, id: string): Promise<void>;
  /** Rebuilds the movie's totals from its reviews (repair and tests, AD-7). */
  recalculateRating(movieId: string): Promise<{ count: number; sum: number }>;
}

export interface ReviewServiceDeps {
  repository: ReviewRepository;
  /** Resolved on every call so a registration by the movies module takes effect at once. */
  ratings: () => MovieRatings;
}

/**
 * The only code that changes a movie's rating totals (AD-6). Each change writes the review
 * first, then applies a delta taken from the review that was actually replaced or removed.
 */
export function createReviewService({ repository, ratings }: ReviewServiceDeps): ReviewService {
  const requireReview = async (id: string): Promise<ReviewRecord> => {
    const review = await repository.findById(id);
    if (!review) throw new NotFoundError(REVIEW_NOT_FOUND);
    return review;
  };

  return {
    async create(actor, movieId, { rating, text }) {
      if (!(await ratings().exists(movieId))) throw new NotFoundError(MOVIE_NOT_FOUND);
      const review = await repository.create({ movieId, userId: actor.id, rating, text });
      await ratings().applyRatingDelta(movieId, 1, rating);
      return toReviewDto(review);
    },

    async list(movieId, { page, limit, skip }) {
      if (!(await ratings().exists(movieId))) throw new NotFoundError(MOVIE_NOT_FOUND);
      const { items, total } = await repository.listByMovie(movieId, { skip, limit });
      return toPage(items.map(toReviewDto), total, page, limit);
    },

    async get(id) {
      return toReviewDto(await requireReview(id));
    },

    async update(actor, id, input) {
      const review = await requireReview(id);
      assertOwnerOrAdmin(
        actor,
        review.userId,
        "Only the review's author or an admin can change it.",
      );
      const result = await repository.update(id, input);
      if (!result) throw new NotFoundError(REVIEW_NOT_FOUND);
      const { previous, current } = result;
      // The write matched a review, so its delta is always applied (INV-5): a racing DELETE
      // subtracts the rating this write stored, and would leave the sum short without it.
      // The delta comes from the replaced document and the patch, not from `current`, which
      // another request may already have changed again.
      const difference = (input.rating ?? previous.rating) - previous.rating;
      if (difference !== 0) await ratings().applyRatingDelta(previous.movieId, 0, difference);
      // Only now decide: a review deleted right after our write is gone, so the answer is 404.
      if (!current) throw new NotFoundError(REVIEW_NOT_FOUND);
      return toReviewDto(current);
    },

    async remove(actor, id) {
      const review = await requireReview(id);
      assertOwnerOrAdmin(
        actor,
        review.userId,
        "Only the review's author or an admin can delete it.",
      );
      const removed = await repository.remove(id);
      if (!removed) throw new NotFoundError(REVIEW_NOT_FOUND);
      await ratings().applyRatingDelta(removed.movieId, -1, -removed.rating);
    },

    async recalculateRating(movieId) {
      const totals = await repository.totalsByMovie(movieId);
      await ratings().setRatingTotals(movieId, totals.count, totals.sum);
      return totals;
    },
  };
}

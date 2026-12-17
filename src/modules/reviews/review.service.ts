import type { AuthUser } from '../../common/auth/auth-user.js';
import { assertOwnerOrAdmin } from '../../common/auth/assert-owner-or-admin.js';
import { NotFoundError } from '../../common/errors/index.js';
import { toPage } from '../../common/http/paging.js';
import type { Paging } from '../../common/http/paging.js';
import type { Page, ReviewDto } from '../../contracts/dto.js';
import type { MovieRatings } from '../../contracts/ports.js';
import { toReviewDto } from './review.mapper.js';
import { DELETED_USER_NAME, MOVIE_NOT_FOUND, REVIEW_NOT_FOUND } from './review.messages.js';
import type { ReviewRecord, ReviewRepository } from './review.repository.js';
import type { CreateReviewBody, UpdateReviewBody } from './review.schemas.js';

export interface ReviewService {
  create(actor: AuthUser, movieId: string, input: CreateReviewBody): Promise<ReviewDto>;
  list(movieId: string, paging: Paging): Promise<Page<ReviewDto>>;
  get(id: string): Promise<ReviewDto>;
  update(actor: AuthUser, id: string, input: UpdateReviewBody): Promise<ReviewDto>;
  remove(actor: AuthUser, id: string): Promise<void>;
  /** The caller's own reviews across movies, newest first (E03-REQ-16). */
  listByUser(userId: string, paging: Paging): Promise<Page<ReviewDto>>;
  /** ReviewCascade: deletes every review of the movie; returns how many. */
  removeAllByMovie(movieId: string): Promise<number>;
  /** ReviewCascade: deletes every review of the user and fixes each movie's totals; returns how many. */
  removeAllByUser(userId: string): Promise<number>;
  /** Rebuilds the movie's totals from its reviews (repair and tests, AD-7). */
  recalculateRating(movieId: string): Promise<{ count: number; sum: number }>;
}

export interface ReviewServiceDeps {
  repository: ReviewRepository;
  /** Resolved on every call so a registration by the movies module takes effect at once. */
  ratings: () => MovieRatings;
  /**
   * Display names by user id; an id missing from the map is a deleted account. Injected so
   * the reviews module never reads another module's data (AD-1); `index.ts` wires the
   * users module's repository here.
   */
  authorNames: (userIds: string[]) => Promise<Map<string, string>>;
}

/**
 * The only code that changes a movie's rating totals (AD-6). Each change writes the review
 * first, then applies a delta taken from the review that was actually replaced or removed.
 */
export function createReviewService({
  repository,
  ratings,
  authorNames,
}: ReviewServiceDeps): ReviewService {
  const requireReview = async (id: string): Promise<ReviewRecord> => {
    const review = await repository.findById(id);
    if (!review) throw new NotFoundError(REVIEW_NOT_FOUND);
    return review;
  };

  /** Maps records to DTOs, asking for all the distinct authors' names in one call. */
  const present = async (records: ReviewRecord[]): Promise<ReviewDto[]> => {
    if (records.length === 0) return [];
    const names = await authorNames([...new Set(records.map((record) => record.userId))]);
    return records.map((record) =>
      toReviewDto(record, names.get(record.userId) ?? DELETED_USER_NAME),
    );
  };
  const presentOne = async (record: ReviewRecord): Promise<ReviewDto> =>
    (await present([record]))[0]!;

  const recalculateRating = async (movieId: string) => {
    const totals = await repository.totalsByMovie(movieId);
    await ratings().setRatingTotals(movieId, totals.count, totals.sum);
    return totals;
  };

  return {
    async create(actor, movieId, { rating, text }) {
      if (!(await ratings().exists(movieId))) throw new NotFoundError(MOVIE_NOT_FOUND);
      const review = await repository.create({ movieId, userId: actor.id, rating, text });
      await ratings().applyRatingDelta(movieId, 1, rating);
      return presentOne(review);
    },

    async list(movieId, { page, limit, skip }) {
      if (!(await ratings().exists(movieId))) throw new NotFoundError(MOVIE_NOT_FOUND);
      const { items, total } = await repository.listByMovie(movieId, { skip, limit });
      return toPage(await present(items), total, page, limit);
    },

    async get(id) {
      return presentOne(await requireReview(id));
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
      return presentOne(current);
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

    async listByUser(userId, { page, limit, skip }) {
      const { items, total } = await repository.listByUser(userId, { skip, limit });
      return toPage(await present(items), total, page, limit);
    },

    async removeAllByMovie(movieId) {
      const removed = await repository.removeAllByMovie(movieId);
      // The partner deletes the movie next. If that step fails, the movie must not keep the
      // totals of reviews that are gone (INV-5), so write what is left (zero, or a racing create).
      if (removed > 0) {
        // If exists() throws, the movie's totals can no longer be trusted, so rebuild them as
        // removeAllByUser does. A failed rebuild is reported: the caller must not delete the
        // movie and call it done while stale totals remain.
        let live = true;
        try {
          live = await ratings().exists(movieId);
        } catch {
          live = true;
        }
        if (live) await recalculateRating(movieId);
      }
      return removed;
    },

    async removeAllByUser(userId) {
      // One review at a time, each subtracted from its own movie by the document that was
      // really removed (the rule `remove` uses). Totals other members change in between are
      // never overwritten, and an interrupted run leaves only the movie being processed to
      // repair (AD-7). The unique {movie,user} index means one review per movie.
      // 'unknown' means exists() threw after the review was already deleted: that movie's totals
      // can no longer be trusted, so they are rebuilt from its reviews instead of skipped.
      const live = new Map<string, boolean | 'unknown'>();
      const movieState = async (movieId: string): Promise<boolean | 'unknown'> => {
        if (!live.has(movieId)) {
          try {
            live.set(movieId, await ratings().exists(movieId));
          } catch {
            live.set(movieId, 'unknown');
          }
        }
        return live.get(movieId)!;
      };
      const repair = (movieId: string) =>
        recalculateRating(movieId).catch((error: unknown) => {
          failure ??= error;
        });
      let removed = 0;
      let failure: unknown;
      for (let review = await repository.removeOneByUser(userId); review;) {
        removed += 1;
        const { movieId, rating } = review;
        const state = await movieState(movieId);
        if (state === 'unknown') {
          await repair(movieId);
        } else if (state) {
          // An orphan review (its movie was deleted during a create) has no totals to fix.
          try {
            await ratings().applyRatingDelta(movieId, -1, -rating);
          } catch {
            // Fall back to rebuilding this movie from its reviews. Keep deleting either way:
            // a retry would not find the reviews that are already gone.
            await repair(movieId);
          }
        }
        review = await repository.removeOneByUser(userId);
      }
      if (failure !== undefined) throw failure;
      return removed;
    },

    recalculateRating,
  };
}

import mongoose from 'mongoose';
import type { ReviewCascade } from '../contracts/ports';
import { getMovieRatings } from '../contracts/registry';
import { ReviewModel } from '../models/review_model';

// Shared rating logic of the reviews (AD-6, AD-7): the controller applies one delta per review
// change, and these functions rebuild totals and run the cascades that Half B's movie and user
// deletes call through the `ReviewCascade` port. The rating port is looked up on every call, so
// the movies controller can register the real `MovieRatings` later.

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

/** Count and rating sum computed from the movie's reviews. */
export async function totalsByMovie(movieId: string): Promise<{ count: number; sum: number }> {
  const [row] = await ReviewModel.aggregate<{ count: number; sum: number }>([
    { $match: { movie: new mongoose.Types.ObjectId(movieId) } },
    { $group: { _id: null, count: { $sum: 1 }, sum: { $sum: '$rating' } } },
  ]);
  return { count: row?.count ?? 0, sum: row?.sum ?? 0 };
}

/** Rebuilds the movie's totals from its reviews (repair and tests, AD-7). */
export async function recalculateRating(movieId: string): Promise<{ count: number; sum: number }> {
  const totals = await totalsByMovie(movieId);
  await getMovieRatings().setRatingTotals(movieId, totals.count, totals.sum);
  return totals;
}

/** Deletes every review of the movie; returns how many. */
export async function removeAllByMovie(movieId: string): Promise<number> {
  if (!isHexId(movieId)) return 0;
  const { deletedCount } = await ReviewModel.deleteMany({ movie: movieId });
  // The partner deletes the movie next. If that step fails, the movie must not keep the
  // totals of reviews that are gone (INV-5), so write what is left (zero, or a racing create).
  if (deletedCount > 0) {
    // If exists() throws, the movie's totals can no longer be trusted, so rebuild them as
    // removeAllByUser does. A failed rebuild is reported: the caller must not delete the
    // movie and call it done while stale totals remain.
    const live = await Promise.resolve()
      .then(() => getMovieRatings().exists(movieId))
      .catch(() => true);
    if (live) await recalculateRating(movieId);
  }
  return deletedCount;
}

/** Deletes every review of the user and fixes each affected movie's totals; returns how many. */
export async function removeAllByUser(userId: string): Promise<number> {
  if (!isHexId(userId)) return 0;
  // One review at a time, each subtracted from its own movie by the document that was
  // really removed (the rule the controller's delete uses). Totals other members change in
  // between are never overwritten, and an interrupted run leaves only the movie being processed
  // to repair (AD-7). The unique {movie,user} index means one review per movie.
  // 'unknown' means exists() threw after the review was already deleted: that movie's totals
  // can no longer be trusted, so they are rebuilt from its reviews instead of skipped.
  const live = new Map<string, boolean | 'unknown'>();
  const movieState = async (movieId: string): Promise<boolean | 'unknown'> => {
    if (!live.has(movieId)) {
      try {
        live.set(movieId, await getMovieRatings().exists(movieId));
      } catch {
        live.set(movieId, 'unknown');
      }
    }
    return live.get(movieId)!;
  };
  let failure: unknown;
  const repair = (movieId: string) =>
    recalculateRating(movieId).catch((error: unknown) => {
      failure ??= error;
    });
  let removed = 0;
  for (
    let review = await ReviewModel.findOneAndDelete({ user: userId }).lean();
    review;
    review = await ReviewModel.findOneAndDelete({ user: userId }).lean()
  ) {
    removed += 1;
    const movieId = review.movie.toHexString();
    const state = await movieState(movieId);
    if (state === 'unknown') {
      await repair(movieId);
    } else if (state) {
      // An orphan review (its movie was deleted during a create) has no totals to fix.
      try {
        await getMovieRatings().applyRatingDelta(movieId, -1, -review.rating);
      } catch {
        // Fall back to rebuilding this movie from its reviews. Keep deleting either way:
        // a retry would not find the reviews that are already gone.
        await repair(movieId);
      }
    }
  }
  if (failure !== undefined) throw failure;
  return removed;
}

/** The `ReviewCascade` port (pair contract 3.5) on top of the functions above. */
export const reviewCascade: ReviewCascade = { removeAllByMovie, removeAllByUser };

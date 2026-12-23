import mongoose from 'mongoose';
import { ReviewCascade } from '../contracts/ports';
import { getMovieRatings } from '../contracts/registry';
import Review from '../models/review_model';

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

export async function totalsByMovie(movieId: string): Promise<{ count: number; sum: number }> {
  const [row] = await Review.aggregate<{ count: number; sum: number }>([
    { $match: { movie: new mongoose.Types.ObjectId(movieId) } },
    { $group: { _id: null, count: { $sum: 1 }, sum: { $sum: '$rating' } } },
  ]);
  return { count: row?.count ?? 0, sum: row?.sum ?? 0 };
}

export async function recalculateRating(movieId: string): Promise<{ count: number; sum: number }> {
  const totals = await totalsByMovie(movieId);
  await getMovieRatings().setRatingTotals(movieId, totals.count, totals.sum);
  return totals;
}

export async function removeAllByMovie(movieId: string): Promise<number> {
  if (!isHexId(movieId)) return 0;
  const { deletedCount } = await Review.deleteMany({ movie: movieId });
  // The movie is deleted next; if that fails, its totals must match what is left.
  if (deletedCount > 0) {
    const live = await Promise.resolve()
      .then(() => getMovieRatings().exists(movieId))
      .catch(() => true);
    if (live) await recalculateRating(movieId);
  }
  return deletedCount;
}

export async function removeAllByUser(userId: string): Promise<number> {
  if (!isHexId(userId)) return 0;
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
    let review = await Review.findOneAndDelete({ user: userId }).lean();
    review;
    review = await Review.findOneAndDelete({ user: userId }).lean()
  ) {
    removed += 1;
    const movieId = review.movie.toHexString();
    const state = await movieState(movieId);
    // The review is gone but exists() failed, so the movie's totals are rebuilt.
    if (state === 'unknown') {
      await repair(movieId);
    } else if (state) {
      try {
        await getMovieRatings().applyRatingDelta(movieId, -1, -review.rating);
      } catch {
        await repair(movieId);
      }
    }
  }
  if (failure !== undefined) throw failure;
  return removed;
}

export const reviewCascade: ReviewCascade = { removeAllByMovie, removeAllByUser };

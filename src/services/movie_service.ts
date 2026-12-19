// Half B's implementation of the MovieRatings port (pair contract 3.5). Only Half A's reviews
// code calls it, through `getMovieRatings()`; `registerHalfBPorts()` registers it.
import Movie from '../models/movie_model';
import { MovieRatings } from '../contracts/ports';

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

/** Recomputes averageRating from the two totals in the same single-document update (AD-6). */
const averageStage = {
  $set: {
    averageRating: {
      $cond: [{ $gt: ['$ratingCount', 0] }, { $divide: ['$ratingSum', '$ratingCount'] }, null],
    },
  },
};

export const movieRatings: MovieRatings = {
  async exists(movieId) {
    if (!isHexId(movieId)) return false;
    return (await Movie.exists({ _id: movieId })) !== null;
  },

  async applyRatingDelta(movieId, countDelta, sumDelta) {
    if (!isHexId(movieId)) return;
    // One pipeline update on one document is atomic, so two reviews at once never lose a delta.
    await Movie.updateOne(
      { _id: movieId },
      [
        {
          $set: {
            ratingCount: { $add: ['$ratingCount', countDelta] },
            ratingSum: { $add: ['$ratingSum', sumDelta] },
          },
        },
        averageStage,
      ],
      { timestamps: false, updatePipeline: true },
    );
  },

  // A missing movie matches nothing, so this is a no-op, never an error (pair contract 3.5).
  async setRatingTotals(movieId, count, sum) {
    if (!isHexId(movieId)) return;
    await Movie.updateOne(
      { _id: movieId },
      [{ $set: { ratingCount: count, ratingSum: sum } }, averageStage],
      { timestamps: false, updatePipeline: true },
    );
  },
};

/** Escapes a search text so it matches literally inside a regex (AD-13). */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A case-insensitive "contains" match for a search text (AD-13). */
export function contains(text: string): RegExp {
  return new RegExp(escapeRegex(text), 'i');
}

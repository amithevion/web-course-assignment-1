// Wiring for the ports in ports.ts. Pair contract section 3.5.
// Each half registers its implementation with one function that createApp() and the seed script
// call (registerHalfAPorts, and Half B's registerHalfBPorts); until then the getters return the
// defaults below (pair contract section 5). A change here needs both partners' OK.
import mongoose from 'mongoose';
import { MovieModel } from '../models/movie_model';
import type { MovieRatings, ReviewCascade } from './ports';

function isValidId(id: string): boolean {
  return mongoose.isValidObjectId(id) && /^[0-9a-fA-F]{24}$/.test(id);
}

/** Recomputes averageRating from the two totals in the same single-document update. */
const averageStage = {
  $set: {
    averageRating: {
      $cond: [{ $gt: ['$ratingCount', 0] }, { $divide: ['$ratingSum', '$ratingCount'] }, null],
    },
  },
};

/** Default MovieRatings: works on the movies collection until Half B registers the real one. */
export const defaultMovieRatings: MovieRatings = {
  async exists(movieId) {
    if (!isValidId(movieId)) return false;
    return (await MovieModel.exists({ _id: movieId })) !== null;
  },

  async applyRatingDelta(movieId, countDelta, sumDelta) {
    if (!isValidId(movieId)) return;
    // One pipeline updateOne: atomic on a single document, no transaction needed (AD-6).
    await MovieModel.updateOne(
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

  async setRatingTotals(movieId, count, sum) {
    if (!isValidId(movieId)) return;
    await MovieModel.updateOne(
      { _id: movieId },
      [{ $set: { ratingCount: count, ratingSum: sum } }, averageStage],
      { timestamps: false, updatePipeline: true },
    );
  },
};

/** Default ReviewCascade: deletes nothing until Half A registers the real one. */
export const defaultReviewCascade: ReviewCascade = {
  async removeAllByMovie() {
    return 0;
  },
  async removeAllByUser() {
    return 0;
  },
};

let movieRatings: MovieRatings = defaultMovieRatings;
let reviewCascade: ReviewCascade = defaultReviewCascade;

export function setMovieRatings(implementation: MovieRatings): void {
  movieRatings = implementation;
}

export function getMovieRatings(): MovieRatings {
  return movieRatings;
}

export function setReviewCascade(implementation: ReviewCascade): void {
  reviewCascade = implementation;
}

export function getReviewCascade(): ReviewCascade {
  return reviewCascade;
}

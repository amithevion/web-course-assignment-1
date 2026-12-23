import mongoose from 'mongoose';
import Movie from '../models/movie_model';
import { MovieRatings, ReviewCascade } from './ports';

function isValidId(id: string): boolean {
  return mongoose.isValidObjectId(id) && /^[0-9a-fA-F]{24}$/.test(id);
}

const averageStage = {
  $set: {
    averageRating: {
      $cond: [{ $gt: ['$ratingCount', 0] }, { $divide: ['$ratingSum', '$ratingCount'] }, null],
    },
  },
};

export const defaultMovieRatings: MovieRatings = {
  async exists(movieId) {
    if (!isValidId(movieId)) return false;
    return (await Movie.exists({ _id: movieId })) !== null;
  },

  async applyRatingDelta(movieId, countDelta, sumDelta) {
    if (!isValidId(movieId)) return;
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

  async setRatingTotals(movieId, count, sum) {
    if (!isValidId(movieId)) return;
    await Movie.updateOne(
      { _id: movieId },
      [{ $set: { ratingCount: count, ratingSum: sum } }, averageStage],
      { timestamps: false, updatePipeline: true },
    );
  },
};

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

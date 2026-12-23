import Movie from '../models/movie_model';
import { MovieRatings } from '../contracts/ports';

const isHexId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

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
    if (!isHexId(movieId)) return;
    await Movie.updateOne(
      { _id: movieId },
      [{ $set: { ratingCount: count, ratingSum: sum } }, averageStage],
      { timestamps: false, updatePipeline: true },
    );
  },
};

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function contains(text: string): RegExp {
  return new RegExp(escapeRegex(text), 'i');
}

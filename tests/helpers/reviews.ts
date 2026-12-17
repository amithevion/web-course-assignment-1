import { MovieModel } from '../../src/contracts/movie-schema.js';

/** The stored rating totals of a movie, read straight from the movies collection. */
export async function storedTotals(movieId: string) {
  const movie = await MovieModel.findById(movieId).lean();
  return {
    count: movie?.ratingCount,
    sum: movie?.ratingSum,
    average: movie?.averageRating ?? null,
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

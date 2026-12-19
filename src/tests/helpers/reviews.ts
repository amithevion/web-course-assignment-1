import Movie from '../../models/movie_model';

/** The stored rating totals of a movie, read straight from the movies collection. */
export async function storedTotals(movieId: string) {
  const movie = await Movie.findById(movieId).lean();
  return {
    count: movie?.ratingCount,
    sum: movie?.ratingSum,
    average: movie?.averageRating ?? null,
  };
}

export const jwtHeader = (token: string) => ({ Authorization: `JWT ${token}` });

/** Runs `check`; when it throws, the error message starts with `context` so a loop says where it failed. */
export async function withContext<T>(context: string, check: () => T | Promise<T>): Promise<T> {
  try {
    return await check();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${context}: ${message}`, { cause: error });
  }
}

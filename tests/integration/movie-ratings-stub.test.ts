import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { MovieModel } from '../../src/contracts/movie-schema.js';
import {
  defaultMovieRatings,
  defaultReviewCascade,
  getMovieRatings,
  getReviewCascade,
  setMovieRatings,
  setReviewCascade,
} from '../../src/contracts/registry.js';
import type { MovieRatings, ReviewCascade } from '../../src/contracts/ports.js';
import { insertMovie, setupTestDb } from '../helpers/index.js';

setupTestDb();

async function totals(id: string) {
  const movie = await MovieModel.findById(id).lean();
  return {
    count: movie?.ratingCount,
    sum: movie?.ratingSum,
    average: movie?.averageRating ?? null,
  };
}

describe('default MovieRatings (contract section 5 stub)', () => {
  it('is what the registry returns until a real one is registered', () => {
    expect(getMovieRatings()).toBe(defaultMovieRatings);
  });

  it('applies deltas atomically and recomputes the average', async () => {
    const movie = await insertMovie();
    const ratings = getMovieRatings();

    await ratings.applyRatingDelta(movie.id, +1, +4);
    expect(await totals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });

    await ratings.applyRatingDelta(movie.id, +1, +2);
    expect(await totals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });

    await ratings.applyRatingDelta(movie.id, -2, -6);
    expect(await totals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it('overwrites the totals with setRatingTotals', async () => {
    const movie = await insertMovie();
    await getMovieRatings().setRatingTotals(movie.id, 3, 12);
    expect(await totals(movie.id)).toEqual({ count: 3, sum: 12, average: 4 });

    await getMovieRatings().setRatingTotals(movie.id, 0, 0);
    expect(await totals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it('treats setRatingTotals on a missing movie as a no-op', async () => {
    const missing = new mongoose.Types.ObjectId().toString();
    await expect(getMovieRatings().setRatingTotals(missing, 2, 8)).resolves.toBeUndefined();
    await expect(getMovieRatings().setRatingTotals('not-an-id', 2, 8)).resolves.toBeUndefined();
    expect(await MovieModel.countDocuments()).toBe(0);
  });

  it('does not lose updates when deltas run concurrently', async () => {
    const movie = await insertMovie();
    await Promise.all(
      Array.from({ length: 20 }, () => getMovieRatings().applyRatingDelta(movie.id, 1, 5)),
    );
    expect(await totals(movie.id)).toEqual({ count: 20, sum: 100, average: 5 });
  });

  it('exists resolves true for a stored movie and false otherwise', async () => {
    const movie = await insertMovie();
    expect(await getMovieRatings().exists(movie.id)).toBe(true);
    expect(await getMovieRatings().exists(new mongoose.Types.ObjectId().toHexString())).toBe(false);
    expect(await getMovieRatings().exists('not-an-id')).toBe(false);
  });
});

describe('default ReviewCascade (contract section 5 stub)', () => {
  it('returns 0 from both methods and deletes nothing', async () => {
    // Story 3.2: building the app registers the reviews implementation, so the stub is
    // exercised directly; review-cascade.test.ts covers what the registry holds.
    const id = new mongoose.Types.ObjectId().toHexString();
    expect(await defaultReviewCascade.removeAllByMovie(id)).toBe(0);
    expect(await defaultReviewCascade.removeAllByUser(id)).toBe(0);
  });
});

describe('registry wiring', () => {
  it('lets each half register its implementation and returns it from the getter', () => {
    const ratings: MovieRatings = {
      exists: async () => true,
      applyRatingDelta: async () => {},
      setRatingTotals: async () => {},
    };
    const cascade: ReviewCascade = {
      removeAllByMovie: async () => 7,
      removeAllByUser: async () => 9,
    };
    try {
      setMovieRatings(ratings);
      setReviewCascade(cascade);
      expect(getMovieRatings()).toBe(ratings);
      expect(getReviewCascade()).toBe(cascade);
    } finally {
      setMovieRatings(defaultMovieRatings);
      setReviewCascade(defaultReviewCascade);
    }
  });
});

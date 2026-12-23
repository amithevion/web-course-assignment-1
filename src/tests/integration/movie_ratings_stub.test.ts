import mongoose from 'mongoose';
import Movie from '../../models/movie_model';
import {
  defaultMovieRatings,
  defaultReviewCascade,
  getMovieRatings,
  getReviewCascade,
  setMovieRatings,
  setReviewCascade,
} from '../../contracts/registry';
import { MovieRatings, ReviewCascade } from '../../contracts/ports';
import appPromise from '../../app';
import Review from '../../models/review_model';
import User from '../../models/user_model';

beforeAll(async () => {
  await appPromise;
  await Promise.all([Movie.init(), Review.init(), User.init()]);
  await Promise.all([Movie.deleteMany(), Review.deleteMany(), User.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([Movie.deleteMany(), Review.deleteMany(), User.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

let counter = 0;

/** Inserts a movie through the model, with the fields it requires. */
async function addMovie(overrides: Record<string, unknown> = {}) {
  counter += 1;
  return Movie.create({
    title: `Test Movie ${counter}`,
    releaseYear: 2000,
    genres: ['Drama'],
    director: 'Test Director',
    actors: [],
    description: '',
    createdBy: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

async function totals(id: string) {
  const movie = await Movie.findById(id).lean();
  return {
    count: movie?.ratingCount,
    sum: movie?.ratingSum,
    average: movie?.averageRating ?? null,
  };
}

describe('default MovieRatings (contract section 5 stub)', () => {
  // Half B's registerHalfBPorts() (called by the app promise) replaces the stub, so this
  // describe puts the stub back to test it and leaves the real one registered afterwards.
  let registered = getMovieRatings();
  beforeAll(() => {
    registered = getMovieRatings();
    setMovieRatings(defaultMovieRatings);
  });
  afterAll(() => {
    setMovieRatings(registered);
  });

  test('is what the registry returns until a real one is registered', () => {
    expect(getMovieRatings()).toBe(defaultMovieRatings);
  });

  test('applies deltas atomically and recomputes the average', async () => {
    const movie = await addMovie();
    const ratings = getMovieRatings();

    await ratings.applyRatingDelta(movie.id, +1, +4);
    expect(await totals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });

    await ratings.applyRatingDelta(movie.id, +1, +2);
    expect(await totals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });

    await ratings.applyRatingDelta(movie.id, -2, -6);
    expect(await totals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('overwrites the totals with setRatingTotals', async () => {
    const movie = await addMovie();
    await getMovieRatings().setRatingTotals(movie.id, 3, 12);
    expect(await totals(movie.id)).toEqual({ count: 3, sum: 12, average: 4 });

    await getMovieRatings().setRatingTotals(movie.id, 0, 0);
    expect(await totals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('treats setRatingTotals on a missing movie as a no-op', async () => {
    const missing = new mongoose.Types.ObjectId().toString();
    await expect(getMovieRatings().setRatingTotals(missing, 2, 8)).resolves.toBeUndefined();
    await expect(getMovieRatings().setRatingTotals('not-an-id', 2, 8)).resolves.toBeUndefined();
    expect(await Movie.countDocuments()).toBe(0);
  });

  test('treats applyRatingDelta on a missing movie or a malformed id as a no-op', async () => {
    const movie = await addMovie();
    const missing = new mongoose.Types.ObjectId().toString();
    await expect(getMovieRatings().applyRatingDelta(missing, 1, 4)).resolves.toBeUndefined();
    await expect(getMovieRatings().applyRatingDelta('not-an-id', 1, 4)).resolves.toBeUndefined();
    expect(await totals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('does not lose updates when deltas run concurrently', async () => {
    const movie = await addMovie();
    await Promise.all(
      Array.from({ length: 20 }, () => getMovieRatings().applyRatingDelta(movie.id, 1, 5)),
    );
    expect(await totals(movie.id)).toEqual({ count: 20, sum: 100, average: 5 });
  });

  test('exists resolves true for a stored movie and false otherwise', async () => {
    const movie = await addMovie();
    expect(await getMovieRatings().exists(movie.id)).toBe(true);
    expect(await getMovieRatings().exists(new mongoose.Types.ObjectId().toHexString())).toBe(false);
    expect(await getMovieRatings().exists('not-an-id')).toBe(false);
  });
});

describe('default ReviewCascade (contract section 5 stub)', () => {
  test('returns 0 from both methods and deletes nothing', async () => {
    // Story 3.2: building the app registers the reviews implementation, so the stub is
    // exercised directly; review_cascade.test.ts covers what the registry holds.
    const id = new mongoose.Types.ObjectId().toHexString();
    expect(await defaultReviewCascade.removeAllByMovie(id)).toBe(0);
    expect(await defaultReviewCascade.removeAllByUser(id)).toBe(0);
  });
});

describe('registry wiring', () => {
  test('lets each half register its implementation and returns it from the getter', () => {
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

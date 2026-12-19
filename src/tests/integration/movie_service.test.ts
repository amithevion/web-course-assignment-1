import mongoose from 'mongoose';
import appPromise from '../../app';
import { defaultMovieRatings, getMovieRatings, setMovieRatings } from '../../contracts/registry';
import Movie from '../../models/movie_model';
import { movieRatings } from '../../services/movie_service';
import { registerHalfBPorts } from '../../services/register_half_b_ports';

// Half B's MovieRatings (pair contract 3.5) against the test database.

let movieId = '';

beforeAll(async () => {
  await appPromise;
  await Movie.init();
});

beforeEach(async () => {
  await Movie.deleteMany();
  const movie = await Movie.create({
    title: 'Ratings Movie',
    releaseYear: 2000,
    genres: ['Drama'],
    director: 'Director',
    createdBy: new mongoose.Types.ObjectId(),
  });
  movieId = movie._id.toHexString();
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

describe('registerHalfBPorts', () => {
  test('the app registers Half B’s MovieRatings, and registering again is harmless', () => {
    expect(getMovieRatings()).toBe(movieRatings);
    setMovieRatings(defaultMovieRatings);
    registerHalfBPorts();
    registerHalfBPorts();
    expect(getMovieRatings()).toBe(movieRatings);
  });
});

describe('movieRatings', () => {
  test('exists is true for a movie and false for an unknown or malformed id', async () => {
    expect(await movieRatings.exists(movieId)).toEqual(true);
    expect(await movieRatings.exists(new mongoose.Types.ObjectId().toHexString())).toEqual(false);
    expect(await movieRatings.exists('abc')).toEqual(false);
  });

  test('applyRatingDelta moves the totals and recomputes the average', async () => {
    await movieRatings.applyRatingDelta(movieId, 1, 4);
    await movieRatings.applyRatingDelta(movieId, 1, 5);
    let movie = await Movie.findById(movieId).lean();
    expect(movie).toMatchObject({ ratingCount: 2, ratingSum: 9, averageRating: 4.5 });
    await movieRatings.applyRatingDelta(movieId, -2, -9);
    movie = await Movie.findById(movieId).lean();
    expect(movie).toMatchObject({ ratingCount: 0, ratingSum: 0, averageRating: null });
  });

  test('concurrent deltas are never lost', async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => movieRatings.applyRatingDelta(movieId, 1, (i % 5) + 1)),
    );
    const movie = await Movie.findById(movieId).lean();
    expect(movie).toMatchObject({ ratingCount: 20, ratingSum: 60, averageRating: 3 });
  });

  test('setRatingTotals overwrites the totals', async () => {
    await movieRatings.setRatingTotals(movieId, 3, 12);
    const movie = await Movie.findById(movieId).lean();
    expect(movie).toMatchObject({ ratingCount: 3, ratingSum: 12, averageRating: 4 });
  });

  test('a missing or malformed movie is a no-op, never an error', async () => {
    const unknown = new mongoose.Types.ObjectId().toHexString();
    await expect(movieRatings.setRatingTotals(unknown, 1, 5)).resolves.toBeUndefined();
    await expect(movieRatings.applyRatingDelta(unknown, 1, 5)).resolves.toBeUndefined();
    await expect(movieRatings.setRatingTotals('abc', 1, 5)).resolves.toBeUndefined();
    await expect(movieRatings.applyRatingDelta('abc', 1, 5)).resolves.toBeUndefined();
  });
});

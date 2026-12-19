import mongoose from 'mongoose';
import Movie from '../../models/movie_model';
import { defaultReviewCascade, getReviewCascade } from '../../contracts/registry';
import Review from '../../models/review_model';
import appPromise from '../../app';
import User from '../../models/user_model';
import request from 'supertest';
import type { Express } from 'express';
import { signAccessToken } from '../../services/token_service';

let app: Express;

beforeAll(async () => {
  app = await appPromise;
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

/** Inserts a user straight into the users collection and signs an access token for it. */
async function addUser(
  options: { role?: 'user' | 'admin'; name?: string; email?: string; createdAt?: Date } = {},
) {
  counter += 1;
  const role = options.role ?? 'user';
  const now = options.createdAt ?? new Date();
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    name: options.name ?? `Test User ${counter}`,
    email: (options.email ?? `user-${counter}@example.com`).toLowerCase(),
    password: 'not-a-real-hash',
    role,
    createdAt: now,
    updatedAt: now,
    __v: 0,
  };
  await mongoose.connection.collection('users').insertOne(doc);
  const user = {
    _id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    role,
    createdAt: now.toISOString(),
  };
  return { user, token: signAccessToken(user._id) };
}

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

/** The stored rating totals of a movie, read straight from the movies collection. */
async function storedTotals(movieId: string) {
  const movie = await Movie.findById(movieId).lean();
  return {
    count: movie?.ratingCount,
    sum: movie?.ratingSum,
    average: movie?.averageRating ?? null,
  };
}

/** Runs `check`; when it throws, the error message starts with `context` so a loop says where it failed. */
async function withContext<T>(context: string, check: () => T | Promise<T>): Promise<T> {
  try {
    return await check();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${context}: ${message}`, { cause: error });
  }
}

/** The partner calls the port the registry holds once the app promise has resolved. */
function cascade() {
  return getReviewCascade();
}

async function review(token: string, movieId: string, rating: number) {
  await request(app)
    .post('/reviews')
    .set('Authorization', 'JWT ' + token)
    .send({ movie: movieId, rating, text: `rating ${rating}` })
    .expect(201);
}

/** Count and sum computed straight from the reviews collection. */
async function fromReviews(movieId: string) {
  const reviews = await Review.find({ movie: movieId }).lean();
  return { count: reviews.length, sum: reviews.reduce((total, r) => total + r.rating, 0) };
}

async function expectConsistent(movieId: string, context: string) {
  const expected = await fromReviews(movieId);
  const stored = await storedTotals(movieId);
  await withContext(context, () => {
    expect({ count: stored.count, sum: stored.sum }).toEqual(expected);
    expect(stored.average).toBe(expected.count === 0 ? null : expected.sum / expected.count);
  });
}

describe('ReviewCascade registration', () => {
  test('Port registered: getReviewCascade() after the app promise is the reviews implementation, not the stub', () => {
    const port = cascade();
    expect(port).not.toBe(defaultReviewCascade);
    expect(typeof port.removeAllByMovie).toBe('function');
    expect(typeof port.removeAllByUser).toBe('function');
  });
});

describe('removeAllByMovie (E03-REQ-15)', () => {
  test('returns 3 for a movie with 3 reviews and leaves none; other movies keep theirs', async () => {
    const movie = await addMovie();
    const other = await addMovie();
    const members = await Promise.all([1, 2, 3].map(() => addUser()));
    for (const [index, { token }] of members.entries()) await review(token, movie.id, index + 2);
    await review(members[0]!.token, other.id, 5);

    expect(await cascade().removeAllByMovie(movie.id)).toBe(3);
    expect(await Review.countDocuments({ movie: movie.id })).toBe(0);
    expect(await Review.countDocuments({ movie: other.id })).toBe(1);
    // The totals describe what is left, in case the movie delete that follows fails.
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
    await expectConsistent(other.id, 'other movie');
  });

  test('returns 0 for a movie without reviews, an unknown movie and a malformed id', async () => {
    const movie = await addMovie();
    const port = cascade();
    expect(await port.removeAllByMovie(movie.id)).toBe(0);
    expect(await port.removeAllByMovie(new mongoose.Types.ObjectId().toHexString())).toBe(0);
    expect(await port.removeAllByMovie('abc')).toBe(0);
  });

  test('works as the partner uses it: cascade, then delete the movie, and no orphan is left', async () => {
    const movie = await addMovie();
    const { token } = await addUser();
    await review(token, movie.id, 4);
    await cascade().removeAllByMovie(movie.id);
    await Movie.deleteOne({ _id: movie.id });
    expect(await Review.countDocuments()).toBe(0);
  });

  test('does not recreate a movie that was already deleted (orphan reviews are just removed)', async () => {
    const movie = await addMovie();
    const { token } = await addUser();
    await review(token, movie.id, 4);
    await Movie.deleteOne({ _id: movie.id });
    expect(await cascade().removeAllByMovie(movie.id)).toBe(1);
    expect(await Movie.countDocuments()).toBe(0);
  });
});

describe('removeAllByUser (E03-REQ-19, OKR-6)', () => {
  test("returns 2 for reviews on 2 movies and both movies' totals equal a recalculation", async () => {
    const [first, second] = [await addMovie(), await addMovie()];
    const leaving = await addUser();
    const staying = await addUser();
    await review(leaving.token, first.id, 5);
    await review(leaving.token, second.id, 1);
    await review(staying.token, first.id, 3);
    await review(staying.token, second.id, 4);

    expect(await cascade().removeAllByUser(leaving.user._id)).toBe(2);

    expect(await Review.countDocuments({ user: leaving.user._id })).toBe(0);
    expect(await storedTotals(first.id)).toEqual({ count: 1, sum: 3, average: 3 });
    expect(await storedTotals(second.id)).toEqual({ count: 1, sum: 4, average: 4 });
    await expectConsistent(first.id, 'first');
    await expectConsistent(second.id, 'second');
    // Other members' reviews stay.
    expect(await Review.countDocuments({ user: staying.user._id })).toBe(2);
  });

  test('a movie whose only reviewer leaves goes back to count 0, sum 0, average null', async () => {
    const movie = await addMovie();
    const { user, token } = await addUser();
    await review(token, movie.id, 4);
    expect(await cascade().removeAllByUser(user._id)).toBe(1);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('returns 0 for a user without reviews, again on a second call, and for an unknown or malformed id', async () => {
    const movie = await addMovie();
    const { user, token } = await addUser();
    const port = cascade();
    expect(await port.removeAllByUser(user._id)).toBe(0);
    await review(token, movie.id, 4);
    expect(await port.removeAllByUser(user._id)).toBe(1);
    expect(await port.removeAllByUser(user._id)).toBe(0);
    expect(await port.removeAllByUser(new mongoose.Types.ObjectId().toHexString())).toBe(0);
    expect(await port.removeAllByUser('abc')).toBe(0);
    await expectConsistent(movie.id, 'after repeats');
  });

  test('orphan review: deletes and counts a review whose movie is gone, and still fixes the live movie', async () => {
    const [gone, live] = [await addMovie(), await addMovie()];
    const { user, token } = await addUser();
    await review(token, gone.id, 3);
    await review(token, live.id, 5);
    await Movie.deleteOne({ _id: gone.id });
    expect(await cascade().removeAllByUser(user._id)).toBe(2);
    expect(await Review.countDocuments()).toBe(0);
    expect(await Movie.countDocuments({ _id: gone.id })).toBe(0);
    expect(await storedTotals(live.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('INV-5 under races: members reviewing the same movies while the user is removed keep totals exact', async () => {
    const movies = await Promise.all([1, 2, 3].map(() => addMovie()));
    const leaving = await addUser();
    for (const [index, movie] of movies.entries()) await review(leaving.token, movie.id, index + 1);
    const others = await Promise.all(Array.from({ length: 6 }, () => addUser()));
    const port = cascade();

    const [removed] = await Promise.all([
      port.removeAllByUser(leaving.user._id),
      ...others.flatMap(({ token }, index) =>
        movies.map((movie) => review(token, movie.id, (index % 5) + 1)),
      ),
    ]);

    expect(removed).toBe(3);
    for (const movie of movies) await expectConsistent(movie.id, `movie ${movie.id}`);
    expect(await Review.countDocuments({ user: leaving.user._id })).toBe(0);
  });

  test('INV-5 under races: two cascades for the same user never subtract a review twice', async () => {
    const movies = await Promise.all([1, 2, 3, 4].map(() => addMovie()));
    const leaving = await addUser();
    const staying = await addUser();
    for (const movie of movies) {
      await review(leaving.token, movie.id, 2);
      await review(staying.token, movie.id, 4);
    }
    const port = cascade();
    const counts = await Promise.all([
      port.removeAllByUser(leaving.user._id),
      port.removeAllByUser(leaving.user._id),
    ]);
    expect(counts[0]! + counts[1]!).toBe(4);
    for (const movie of movies) {
      expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    }
  });

  test('after the cascade the member lists no reviews and the movie lists only the others', async () => {
    const movie = await addMovie();
    const leaving = await addUser();
    const staying = await addUser();
    await review(leaving.token, movie.id, 1);
    await review(staying.token, movie.id, 5);
    await cascade().removeAllByUser(leaving.user._id);
    const mine = await request(app).get(`/reviews?user=${leaving.user._id}`);
    expect(mine.body).toEqual([]);
    const list = await request(app).get(`/reviews?movie=${movie.id}`);
    expect(list.body.map((r: { user: string }) => r.user)).toEqual([staying.user._id]);
  });
});

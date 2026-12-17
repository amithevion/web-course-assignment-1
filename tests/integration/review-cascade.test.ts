import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { MovieModel } from '../../src/contracts/movie-schema.js';
import { defaultReviewCascade, getReviewCascade } from '../../src/contracts/registry.js';
import { ReviewModel } from '../../src/modules/reviews/review.model.js';
import {
  api,
  bearer,
  createUser,
  insertMovie,
  setupTestDb,
  storedTotals,
} from '../helpers/index.js';

setupTestDb();

/** The partner calls the port the registry holds once the app is built. */
function cascade() {
  createApp();
  return getReviewCascade();
}

async function review(token: string, movieId: string, rating: number) {
  await api()
    .post(`/api/v1/movies/${movieId}/reviews`)
    .set(bearer(token))
    .send({ rating, text: `rating ${rating}` })
    .expect(201);
}

/** Count and sum computed straight from the reviews collection. */
async function fromReviews(movieId: string) {
  const reviews = await ReviewModel.find({ movie: movieId }).lean();
  return { count: reviews.length, sum: reviews.reduce((total, r) => total + r.rating, 0) };
}

async function expectConsistent(movieId: string, context: string) {
  const expected = await fromReviews(movieId);
  const stored = await storedTotals(movieId);
  expect({ count: stored.count, sum: stored.sum }, context).toEqual(expected);
  expect(stored.average, context).toBe(expected.count === 0 ? null : expected.sum / expected.count);
}

describe('ReviewCascade registration', () => {
  it('Port registered: getReviewCascade() after createApp() is the reviews implementation, not the stub', () => {
    const port = cascade();
    expect(port).not.toBe(defaultReviewCascade);
    expect(typeof port.removeAllByMovie).toBe('function');
    expect(typeof port.removeAllByUser).toBe('function');
  });
});

describe('removeAllByMovie (E03-REQ-15)', () => {
  it('returns 3 for a movie with 3 reviews and leaves none; other movies keep theirs', async () => {
    const movie = await insertMovie();
    const other = await insertMovie();
    const members = await Promise.all([1, 2, 3].map(() => createUser()));
    for (const [index, { token }] of members.entries()) await review(token, movie.id, index + 2);
    await review(members[0]!.token, other.id, 5);

    expect(await cascade().removeAllByMovie(movie.id)).toBe(3);
    expect(await ReviewModel.countDocuments({ movie: movie.id })).toBe(0);
    expect(await ReviewModel.countDocuments({ movie: other.id })).toBe(1);
    // The totals describe what is left, in case the movie delete that follows fails.
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
    await expectConsistent(other.id, 'other movie');
  });

  it('returns 0 for a movie without reviews, an unknown movie and a malformed id', async () => {
    const movie = await insertMovie();
    const port = cascade();
    expect(await port.removeAllByMovie(movie.id)).toBe(0);
    expect(await port.removeAllByMovie(new mongoose.Types.ObjectId().toHexString())).toBe(0);
    expect(await port.removeAllByMovie('abc')).toBe(0);
  });

  it('works as the partner uses it: cascade, then delete the movie, and no orphan is left', async () => {
    const movie = await insertMovie();
    const { token } = await createUser();
    await review(token, movie.id, 4);
    await cascade().removeAllByMovie(movie.id);
    await MovieModel.deleteOne({ _id: movie.id });
    expect(await ReviewModel.countDocuments()).toBe(0);
  });

  it('does not recreate a movie that was already deleted (orphan reviews are just removed)', async () => {
    const movie = await insertMovie();
    const { token } = await createUser();
    await review(token, movie.id, 4);
    await MovieModel.deleteOne({ _id: movie.id });
    expect(await cascade().removeAllByMovie(movie.id)).toBe(1);
    expect(await MovieModel.countDocuments()).toBe(0);
  });
});

describe('removeAllByUser (E03-REQ-19, OKR-6)', () => {
  it("returns 2 for reviews on 2 movies and both movies' totals equal a recalculation", async () => {
    const [first, second] = [await insertMovie(), await insertMovie()];
    const leaving = await createUser();
    const staying = await createUser();
    await review(leaving.token, first.id, 5);
    await review(leaving.token, second.id, 1);
    await review(staying.token, first.id, 3);
    await review(staying.token, second.id, 4);

    expect(await cascade().removeAllByUser(leaving.user.id)).toBe(2);

    expect(await ReviewModel.countDocuments({ user: leaving.user.id })).toBe(0);
    expect(await storedTotals(first.id)).toEqual({ count: 1, sum: 3, average: 3 });
    expect(await storedTotals(second.id)).toEqual({ count: 1, sum: 4, average: 4 });
    await expectConsistent(first.id, 'first');
    await expectConsistent(second.id, 'second');
    // Other members' reviews stay.
    expect(await ReviewModel.countDocuments({ user: staying.user.id })).toBe(2);
  });

  it('a movie whose only reviewer leaves goes back to count 0, sum 0, average null', async () => {
    const movie = await insertMovie();
    const { user, token } = await createUser();
    await review(token, movie.id, 4);
    expect(await cascade().removeAllByUser(user.id)).toBe(1);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it('returns 0 for a user without reviews, again on a second call, and for an unknown or malformed id', async () => {
    const movie = await insertMovie();
    const { user, token } = await createUser();
    const port = cascade();
    expect(await port.removeAllByUser(user.id)).toBe(0);
    await review(token, movie.id, 4);
    expect(await port.removeAllByUser(user.id)).toBe(1);
    expect(await port.removeAllByUser(user.id)).toBe(0);
    expect(await port.removeAllByUser(new mongoose.Types.ObjectId().toHexString())).toBe(0);
    expect(await port.removeAllByUser('abc')).toBe(0);
    await expectConsistent(movie.id, 'after repeats');
  });

  it('orphan review: deletes and counts a review whose movie is gone, and still fixes the live movie', async () => {
    const [gone, live] = [await insertMovie(), await insertMovie()];
    const { user, token } = await createUser();
    await review(token, gone.id, 3);
    await review(token, live.id, 5);
    await MovieModel.deleteOne({ _id: gone.id });
    expect(await cascade().removeAllByUser(user.id)).toBe(2);
    expect(await ReviewModel.countDocuments()).toBe(0);
    expect(await MovieModel.countDocuments({ _id: gone.id })).toBe(0);
    expect(await storedTotals(live.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it('INV-5 under races: members reviewing the same movies while the user is removed keep totals exact', async () => {
    const movies = await Promise.all([1, 2, 3].map(() => insertMovie()));
    const leaving = await createUser();
    for (const [index, movie] of movies.entries()) await review(leaving.token, movie.id, index + 1);
    const others = await Promise.all(Array.from({ length: 6 }, () => createUser()));
    const port = cascade();

    const [removed] = await Promise.all([
      port.removeAllByUser(leaving.user.id),
      ...others.flatMap(({ token }, index) =>
        movies.map((movie) => review(token, movie.id, (index % 5) + 1)),
      ),
    ]);

    expect(removed).toBe(3);
    for (const movie of movies) await expectConsistent(movie.id, `movie ${movie.id}`);
    expect(await ReviewModel.countDocuments({ user: leaving.user.id })).toBe(0);
  });

  it('INV-5 under races: two cascades for the same user never subtract a review twice', async () => {
    const movies = await Promise.all([1, 2, 3, 4].map(() => insertMovie()));
    const leaving = await createUser();
    const staying = await createUser();
    for (const movie of movies) {
      await review(leaving.token, movie.id, 2);
      await review(staying.token, movie.id, 4);
    }
    const port = cascade();
    const counts = await Promise.all([
      port.removeAllByUser(leaving.user.id),
      port.removeAllByUser(leaving.user.id),
    ]);
    expect(counts[0]! + counts[1]!).toBe(4);
    for (const movie of movies) {
      expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    }
  });

  it('after the cascade the member lists no reviews and the movie lists only the others', async () => {
    const movie = await insertMovie();
    const leaving = await createUser();
    const staying = await createUser();
    await review(leaving.token, movie.id, 1);
    await review(staying.token, movie.id, 5);
    await cascade().removeAllByUser(leaving.user.id);
    const mine = await api().get('/api/v1/users/me/reviews').set(bearer(leaving.token));
    expect(mine.body.data).toEqual([]);
    const list = await api().get(`/api/v1/movies/${movie.id}/reviews`);
    expect(list.body.data.map((r: { user: { id: string } }) => r.user.id)).toEqual([
      staying.user.id,
    ]);
  });
});

import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import reviewController from '../../controllers/review_controller';
import Review from '../../models/review_model';
import { removeAllByMovie, removeAllByUser, totalsByMovie } from '../../services/review_service';
import { createUser, insertMovie, setupTestDb } from '../helpers';

setupTestDb();

const newId = () => new mongoose.Types.ObjectId().toHexString();
const asUser = (_id: string) => ({ _id, role: 'user' as const });

/** The document a rule answers with; a refusal fails the test. */
async function made<T>(result: Promise<{ value: T } | { error: string; status: number }>) {
  const outcome = await result;
  if ('error' in outcome) throw new Error(`${outcome.status} ${outcome.error}`);
  return outcome.value;
}

/** Runs the list handler with a query and returns what it sent. */
async function list(query: Record<string, string>) {
  const sent = { status: 0, body: undefined as unknown };
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(body: unknown) {
      sent.body = body;
      return res;
    },
    send(body: unknown) {
      sent.body = body;
      return res;
    },
  };
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  await reviewController.getAll({ query } as unknown as Request, res as unknown as Response);
  log.mockRestore();
  return sent as { status: number; body: { text: string }[] };
}

async function setup() {
  const { user } = await createUser({ name: 'Dana Levi' });
  const movie = await insertMovie();
  return { user, movieId: movie.id as string };
}

describe('review model, controller queries and review service', () => {
  it('creates a review and returns the stored document', async () => {
    const { user, movieId } = await setup();
    const doc = await made(
      reviewController.createReview(asUser(user._id), { movie: movieId, rating: 4, text: 'Great' }),
    );
    expect(doc.toJSON()).toMatchObject({ rating: 4, text: 'Great', __v: 0 });
    expect(String(doc.movie)).toBe(movieId);
    expect(String(doc.user)).toBe(user._id);
    expect(doc.id).toMatch(/^[0-9a-f]{24}$/);
    expect(doc.createdAt).toBeInstanceOf(Date);
    expect(await Review.countDocuments()).toBe(1);
  });

  it('INV-4: a second review by the same user on the same movie is a 400 failure', async () => {
    const { user, movieId } = await setup();
    const input = { movie: movieId, rating: 4, text: 'a' };
    await reviewController.createReview(asUser(user._id), input);
    const second = await reviewController.createReview(asUser(user._id), { ...input, rating: 1 });
    expect(second).toEqual({ error: 'You have already reviewed this movie.', status: 400 });
    expect(await Review.countDocuments()).toBe(1);
  });

  it('lets different users review one movie, and one user review different movies', async () => {
    const { user, movieId } = await setup();
    const { user: other } = await createUser();
    const second = await insertMovie();
    await reviewController.createReview(asUser(user._id), { movie: movieId, rating: 4, text: 'a' });
    await reviewController.createReview(asUser(other._id), {
      movie: movieId,
      rating: 2,
      text: 'b',
    });
    await reviewController.createReview(asUser(user._id), {
      movie: second.id,
      rating: 3,
      text: 'c',
    });
    expect(await Review.countDocuments()).toBe(3);
  });

  it('getById sends the stored document, 404 for an unknown or malformed id', async () => {
    const { user, movieId } = await setup();
    const created = await made(
      reviewController.createReview(asUser(user._id), { movie: movieId, rating: 5, text: 'x' }),
    );
    const sent = { status: 0, body: undefined as unknown };
    const res = {
      status(code: number) {
        sent.status = code;
        return res;
      },
      json(body: unknown) {
        sent.body = body;
        return res;
      },
      send(body: unknown) {
        sent.body = body;
        return res;
      },
    };
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await reviewController.getById({ params: { id: created.id } } as never, res as never);
    expect(sent.status).toBe(200);
    expect(JSON.parse(JSON.stringify(sent.body))).toEqual(JSON.parse(JSON.stringify(created)));
    for (const id of [newId(), 'abc']) {
      await reviewController.getById({ params: { id } } as never, res as never);
      expect(sent.status).toBe(404);
    }
    log.mockRestore();
  });

  it('getAll with ?movie= sends that movie reviews as an array, newest first', async () => {
    const movie = await insertMovie();
    const other = await insertMovie();
    const authors = await Promise.all([1, 2, 3].map(() => createUser()));
    const base = Date.now();
    for (const [index, { user }] of authors.entries()) {
      await Review.create({
        movie: movie.id,
        user: user._id,
        rating: index + 1,
        text: `r${index + 1}`,
        createdAt: new Date(base + index * 1000),
      });
    }
    await Review.create({ movie: other.id, user: authors[0]!.user._id, rating: 1, text: 'else' });
    const sent = await list({ movie: movie.id });
    expect(sent.status).toBe(200);
    expect(sent.body.map((r) => r.text)).toEqual(['r3', 'r2', 'r1']);
    expect((await list({ movie: other.id })).body.map((r) => r.text)).toEqual(['else']);
  });

  it('getAll with ?movie= of a movie nobody reviewed is an empty array, of an unknown movie a 404', async () => {
    const movie = await insertMovie();
    expect(await list({ movie: movie.id })).toMatchObject({ status: 200, body: [] });
    expect((await list({ movie: newId() })).status).toBe(404);
  });

  it('updateReview changes only the given fields and moves updatedAt forward', async () => {
    const { user, movieId } = await setup();
    const created = await made(
      reviewController.createReview(asUser(user._id), {
        movie: movieId,
        rating: 4,
        text: 'a',
      }),
    );
    const rated = await made(
      reviewController.updateReview(asUser(user._id), created.id, { rating: 5 }),
    );
    expect(rated).toMatchObject({ rating: 5, text: 'a' });
    expect(String(rated.user)).toBe(user._id);
    const edited = await made(
      reviewController.updateReview(asUser(user._id), created.id, { text: 'b' }),
    );
    expect(edited).toMatchObject({ rating: 5, text: 'b' });
    expect(edited.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
  });

  it('updateReview answers a 404 failure for an unknown id', async () => {
    expect(await reviewController.updateReview(asUser(newId()), newId(), { rating: 2 })).toEqual({
      error: 'Review not found.',
      status: 404,
    });
  });

  it('removeReview deletes the review and a second call is a 404 failure', async () => {
    const { user, movieId } = await setup();
    const created = await made(
      reviewController.createReview(asUser(user._id), {
        movie: movieId,
        rating: 2,
        text: 'a',
      }),
    );
    await reviewController.removeReview(asUser(user._id), created.id);
    expect(await reviewController.removeReview(asUser(user._id), created.id)).toMatchObject({
      status: 404,
    });
    expect(await Review.countDocuments()).toBe(0);
  });

  it('totalsByMovie sums the stored reviews, and is 0/0 with none', async () => {
    const movie = await insertMovie();
    expect(await totalsByMovie(movie.id)).toEqual({ count: 0, sum: 0 });
    for (const rating of [4, 2, 5]) {
      const { user } = await createUser();
      await reviewController.createReview(asUser(user._id), { movie: movie.id, rating, text: 'x' });
    }
    expect(await totalsByMovie(movie.id)).toEqual({ count: 3, sum: 11 });
  });

  it("getAll with ?user= sends only that user's reviews, newest first", async () => {
    const { user } = await setup();
    const { user: other } = await createUser();
    const movies = await Promise.all([1, 2, 3].map(() => insertMovie()));
    const base = Date.now();
    for (const [index, movie] of movies.entries()) {
      await Review.create({
        movie: movie.id,
        user: user._id,
        rating: index + 1,
        text: `mine ${index + 1}`,
        createdAt: new Date(base + index * 1000),
      });
    }
    await Review.create({ movie: movies[0]!.id, user: other._id, rating: 5, text: 'theirs' });
    expect((await list({ user: user._id })).body.map((r) => r.text)).toEqual([
      'mine 3',
      'mine 2',
      'mine 1',
    ]);
    expect(await list({ user: newId() })).toMatchObject({ status: 200, body: [] });
    expect((await list({ movie: movies[0]!.id, user: other._id })).body).toHaveLength(1);
  });

  it('removeAllByMovie deletes every review of that movie only and returns the count', async () => {
    const movie = await insertMovie();
    const keep = await insertMovie();
    for (const rating of [1, 3, 5]) {
      const { user } = await createUser();
      await reviewController.createReview(asUser(user._id), { movie: movie.id, rating, text: 'x' });
    }
    const { user } = await createUser();
    await reviewController.createReview(asUser(user._id), { movie: keep.id, rating: 2, text: 'y' });
    expect(await removeAllByMovie(movie.id)).toBe(3);
    expect(await Review.countDocuments({ movie: movie.id })).toBe(0);
    expect(await Review.countDocuments({ movie: keep.id })).toBe(1);
    expect(await removeAllByMovie(movie.id)).toBe(0);
    expect(await removeAllByMovie('abc')).toBe(0);
  });

  it('removeAllByUser deletes every review of the user, leaves the others, and ignores a malformed id', async () => {
    const { user, movieId } = await setup();
    const second = await insertMovie();
    const { user: other } = await createUser();
    await reviewController.createReview(asUser(user._id), { movie: movieId, rating: 4, text: 'a' });
    await reviewController.createReview(asUser(user._id), {
      movie: second.id,
      rating: 2,
      text: 'b',
    });
    await reviewController.createReview(asUser(other._id), {
      movie: movieId,
      rating: 5,
      text: 'c',
    });
    expect(await removeAllByUser(user._id)).toBe(2);
    expect(await Review.countDocuments({ user: user._id })).toBe(0);
    expect(await removeAllByUser(user._id)).toBe(0);
    expect(await removeAllByUser('abc')).toBe(0);
    expect(await Review.countDocuments({ user: other._id })).toBe(1);
  });
});

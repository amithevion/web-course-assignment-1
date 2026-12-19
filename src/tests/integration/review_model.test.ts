import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import reviewController from '../../controllers/review_controller';
import Review from '../../models/review_model';
import { removeAllByMovie, removeAllByUser, totalsByMovie } from '../../services/review_service';
import appPromise from '../../app';
import Movie from '../../models/movie_model';
import User from '../../models/user_model';
import { signAccessToken } from '../../services/token_service';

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
  const { user } = await addUser({ name: 'Dana Levi' });
  const movie = await addMovie();
  return { user, movieId: movie.id as string };
}

describe('review model, controller queries and review service', () => {
  test('creates a review and returns the stored document', async () => {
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

  test('INV-4: a second review by the same user on the same movie is a 400 failure', async () => {
    const { user, movieId } = await setup();
    const input = { movie: movieId, rating: 4, text: 'a' };
    await reviewController.createReview(asUser(user._id), input);
    const second = await reviewController.createReview(asUser(user._id), { ...input, rating: 1 });
    expect(second).toEqual({ error: 'You have already reviewed this movie.', status: 400 });
    expect(await Review.countDocuments()).toBe(1);
  });

  test('lets different users review one movie, and one user review different movies', async () => {
    const { user, movieId } = await setup();
    const { user: other } = await addUser();
    const second = await addMovie();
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

  test('getById sends the stored document, 404 for an unknown or malformed id', async () => {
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

  test('getAll with ?movie= sends that movie reviews as an array, newest first', async () => {
    const movie = await addMovie();
    const other = await addMovie();
    const authors = await Promise.all([1, 2, 3].map(() => addUser()));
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

  test('getAll with ?movie= of a movie nobody reviewed is an empty array, of an unknown movie a 404', async () => {
    const movie = await addMovie();
    expect(await list({ movie: movie.id })).toMatchObject({ status: 200, body: [] });
    expect((await list({ movie: newId() })).status).toBe(404);
  });

  test('updateReview changes only the given fields and moves updatedAt forward', async () => {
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

  test('updateReview answers a 404 failure for an unknown id', async () => {
    expect(await reviewController.updateReview(asUser(newId()), newId(), { rating: 2 })).toEqual({
      error: 'Review not found.',
      status: 404,
    });
  });

  test('removeReview deletes the review and a second call is a 404 failure', async () => {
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

  test('totalsByMovie sums the stored reviews, and is 0/0 with none', async () => {
    const movie = await addMovie();
    expect(await totalsByMovie(movie.id)).toEqual({ count: 0, sum: 0 });
    for (const rating of [4, 2, 5]) {
      const { user } = await addUser();
      await reviewController.createReview(asUser(user._id), { movie: movie.id, rating, text: 'x' });
    }
    expect(await totalsByMovie(movie.id)).toEqual({ count: 3, sum: 11 });
  });

  test("getAll with ?user= sends only that user's reviews, newest first", async () => {
    const { user } = await setup();
    const { user: other } = await addUser();
    const movies = await Promise.all([1, 2, 3].map(() => addMovie()));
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

  test('removeAllByMovie deletes every review of that movie only and returns the count', async () => {
    const movie = await addMovie();
    const keep = await addMovie();
    for (const rating of [1, 3, 5]) {
      const { user } = await addUser();
      await reviewController.createReview(asUser(user._id), { movie: movie.id, rating, text: 'x' });
    }
    const { user } = await addUser();
    await reviewController.createReview(asUser(user._id), { movie: keep.id, rating: 2, text: 'y' });
    expect(await removeAllByMovie(movie.id)).toBe(3);
    expect(await Review.countDocuments({ movie: movie.id })).toBe(0);
    expect(await Review.countDocuments({ movie: keep.id })).toBe(1);
    expect(await removeAllByMovie(movie.id)).toBe(0);
    expect(await removeAllByMovie('abc')).toBe(0);
  });

  test('removeAllByUser deletes every review of the user, leaves the others, and ignores a malformed id', async () => {
    const { user, movieId } = await setup();
    const second = await addMovie();
    const { user: other } = await addUser();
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

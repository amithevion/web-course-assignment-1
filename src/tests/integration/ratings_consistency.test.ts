import type { AuthUser } from '../../common/auth_middleware';
import { getMovieRatings } from '../../contracts/registry';
import Movie from '../../models/movie_model';
import Review from '../../models/review_model';
import reviewController from '../../controllers/review_controller';
import { recalculateRating } from '../../services/review_service';
import mongoose from 'mongoose';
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

/** Small seeded PRNG (mulberry32) so a failing sequence can be replayed from its seed. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Count and sum computed straight from the reviews collection, never through recalculateRating. */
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

describe('rating totals follow review changes (E03-REQ-11..14)', () => {
  test('scripted: create 4 and 2, edit 4 to 5, delete the 2, repeat review gets 400', async () => {
    const movie = await addMovie();
    const first = await addUser();
    const second = await addUser();

    const post = (token: string, rating: number, text: string) =>
      request(app)
        .post('/reviews')
        .set('Authorization', 'JWT ' + token)
        .send({ movie: movie.id, rating, text });
    const a = await post(first.token, 4, 'a');
    const b = await post(second.token, 2, 'b');
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });

    await request(app)
      .put(`/reviews/${a.body._id}`)
      .set('Authorization', 'JWT ' + first.token)
      .send({ rating: 5 })
      .expect(200);
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 7, average: 3.5 });

    await request(app)
      .delete(`/reviews/${b.body._id}`)
      .set('Authorization', 'JWT ' + second.token)
      .expect(204);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });

    await post(first.token, 1, 'again').expect(400);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
    await expectConsistent(movie.id, 'scripted');
  });

  test('concurrent creates by different members all count', async () => {
    const movie = await addMovie();
    const members = await Promise.all(Array.from({ length: 12 }, () => addUser()));
    await Promise.all(
      members.map(({ user }, index) =>
        reviewController.createReview(
          { _id: user._id, role: 'user' },
          { movie: movie.id, rating: (index % 5) + 1, text: 'x' },
        ),
      ),
    );
    await expectConsistent(movie.id, 'concurrent creates');
    expect((await storedTotals(movie.id)).count).toBe(12);
  });

  test('recalculateRating rebuilds drifted totals from the reviews', async () => {
    const movie = await addMovie();
    const members = await Promise.all([3, 5, 1].map(() => addUser()));
    for (const [index, { user }] of members.entries()) {
      await reviewController.createReview(
        { _id: user._id, role: 'user' },
        { movie: movie.id, rating: [3, 5, 1][index]!, text: 'x' },
      );
    }
    await getMovieRatings().setRatingTotals(movie.id, 99, 999);
    expect((await storedTotals(movie.id)).count).toBe(99);

    expect(await recalculateRating(movie.id)).toEqual({ count: 3, sum: 9 });
    expect(await storedTotals(movie.id)).toEqual({ count: 3, sum: 9, average: 3 });
  });

  test('recalculateRating of a movie without reviews gives 0, 0 and a null average', async () => {
    const movie = await addMovie({ ratingCount: 4, ratingSum: 12, averageRating: 3 });
    await recalculateRating(movie.id);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test("reviews of one movie never change another movie's totals", async () => {
    const [a, b] = [await addMovie(), await addMovie()];
    const { user } = await addUser();
    await reviewController.createReview(
      { _id: user._id, role: 'user' },
      { movie: a.id, rating: 5, text: 'x' },
    );
    expect(await storedTotals(b.id)).toEqual({ count: 0, sum: 0, average: null });
    expect(await Movie.countDocuments({ ratingCount: 1 })).toBe(1);
  });
});

describe('E03-REQ-17 (OKR-6): seeded random sequences keep the stored totals equal to the reviews', () => {
  test.each([20261217, 7, 424242])(
    'seed %i: 50 create, update and delete operations',
    async (seed) => {
      const rand = random(seed);
      const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)]!;
      const movies = await Promise.all([addMovie(), addMovie(), addMovie()]);
      const members = await Promise.all(Array.from({ length: 4 }, () => addUser()));
      const admin = await addUser({ role: 'admin' });
      const asUser = (_id: string): AuthUser => ({ _id, role: 'user' });
      const reviewIds: string[] = [];
      let conflicts = 0;

      for (let step = 1; step <= 50; step += 1) {
        const roll = rand();
        let label: string;
        if (roll < 0.5 || reviewIds.length === 0) {
          const movie = pick(movies);
          const { user } = pick(members);
          const rating = 1 + Math.floor(rand() * 5);
          label = `create movie=${movie.id} user=${user._id} rating=${rating}`;
          const created = await reviewController.createReview(asUser(user._id), {
            movie: movie.id,
            rating,
            text: 'x',
          });
          if ('error' in created) {
            // The only refusal a member can meet here is the second review of one movie.
            expect(created).toEqual({
              error: 'You have already reviewed this movie.',
              status: 400,
            });
            conflicts += 1;
          } else {
            reviewIds.push(created.value.id);
          }
        } else if (roll < 0.75) {
          const id = pick(reviewIds);
          const rating = 1 + Math.floor(rand() * 5);
          label = `update review=${id} rating=${rating}`;
          await reviewController.updateReview({ _id: admin.user._id, role: 'admin' }, id, {
            rating,
          });
        } else {
          const id = pick(reviewIds);
          label = `delete review=${id}`;
          await reviewController.removeReview({ _id: admin.user._id, role: 'admin' }, id);
          reviewIds.splice(reviewIds.indexOf(id), 1);
        }
        for (const movie of movies) {
          await expectConsistent(movie.id, `seed ${seed}, step ${step} (${label})`);
        }
      }
      expect(await Review.countDocuments()).toBe(reviewIds.length);
      expect(conflicts).toBeGreaterThan(0);
    },
  );
});

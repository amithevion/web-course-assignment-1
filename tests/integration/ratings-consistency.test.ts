import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../src/common/errors/index.js';
import type { AuthUser } from '../../src/common/auth/auth-user.js';
import { MovieModel } from '../../src/contracts/movie-schema.js';
import { getMovieRatings } from '../../src/contracts/registry.js';
import { ReviewModel } from '../../src/modules/reviews/review.model.js';
import { reviewRepository } from '../../src/modules/reviews/review.repository.js';
import { userRepository } from '../../src/modules/users/user.repository.js';
import { createReviewService } from '../../src/modules/reviews/review.service.js';
import {
  api,
  bearer,
  createUser,
  insertMovie,
  setupTestDb,
  storedTotals,
} from '../helpers/index.js';

setupTestDb();

const service = createReviewService({
  repository: reviewRepository,
  ratings: getMovieRatings,
  authorNames: (ids) => userRepository.namesByIds(ids),
});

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
  const reviews = await ReviewModel.find({ movie: movieId }).lean();
  return { count: reviews.length, sum: reviews.reduce((total, r) => total + r.rating, 0) };
}

async function expectConsistent(movieId: string, context: string) {
  const expected = await fromReviews(movieId);
  const stored = await storedTotals(movieId);
  expect(
    { count: stored.count, sum: stored.sum },
    `${context}: stored totals differ from the reviews`,
  ).toEqual(expected);
  expect(stored.average, context).toBe(expected.count === 0 ? null : expected.sum / expected.count);
}

describe('rating totals follow review changes (E03-REQ-11..14)', () => {
  it('scripted: create 4 and 2, edit 4 to 5, delete the 2, repeat review gets 409', async () => {
    const movie = await insertMovie();
    const first = await createUser();
    const second = await createUser();
    const url = `/api/v1/movies/${movie.id}/reviews`;

    const a = await api().post(url).set(bearer(first.token)).send({ rating: 4, text: 'a' });
    const b = await api().post(url).set(bearer(second.token)).send({ rating: 2, text: 'b' });
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });

    await api()
      .patch(`/api/v1/reviews/${a.body.id}`)
      .set(bearer(first.token))
      .send({ rating: 5 })
      .expect(200);
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 7, average: 3.5 });

    await api().delete(`/api/v1/reviews/${b.body.id}`).set(bearer(second.token)).expect(204);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });

    await api().post(url).set(bearer(first.token)).send({ rating: 1, text: 'again' }).expect(409);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
    await expectConsistent(movie.id, 'scripted');
  });

  it('concurrent creates by different members all count', async () => {
    const movie = await insertMovie();
    const members = await Promise.all(Array.from({ length: 12 }, () => createUser()));
    await Promise.all(
      members.map(({ user }, index) =>
        service.create({ id: user.id, role: 'user' }, movie.id, {
          rating: (index % 5) + 1,
          text: 'x',
        }),
      ),
    );
    await expectConsistent(movie.id, 'concurrent creates');
    expect((await storedTotals(movie.id)).count).toBe(12);
  });

  it('recalculateRating rebuilds drifted totals from the reviews', async () => {
    const movie = await insertMovie();
    const members = await Promise.all([3, 5, 1].map(() => createUser()));
    for (const [index, { user }] of members.entries()) {
      await service.create({ id: user.id, role: 'user' }, movie.id, {
        rating: [3, 5, 1][index]!,
        text: 'x',
      });
    }
    await getMovieRatings().setRatingTotals(movie.id, 99, 999);
    expect((await storedTotals(movie.id)).count).toBe(99);

    expect(await service.recalculateRating(movie.id)).toEqual({ count: 3, sum: 9 });
    expect(await storedTotals(movie.id)).toEqual({ count: 3, sum: 9, average: 3 });
  });

  it('recalculateRating of a movie without reviews gives 0, 0 and a null average', async () => {
    const movie = await insertMovie({ ratingCount: 4, ratingSum: 12, averageRating: 3 });
    await service.recalculateRating(movie.id);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it("reviews of one movie never change another movie's totals", async () => {
    const [a, b] = [await insertMovie(), await insertMovie()];
    const { user } = await createUser();
    await service.create({ id: user.id, role: 'user' }, a.id, { rating: 5, text: 'x' });
    expect(await storedTotals(b.id)).toEqual({ count: 0, sum: 0, average: null });
    expect(await MovieModel.countDocuments({ ratingCount: 1 })).toBe(1);
  });
});

describe('E03-REQ-17 (OKR-6): seeded random sequences keep the stored totals equal to the reviews', () => {
  it.each([20261217, 7, 424242])(
    'seed %i: 50 create, update and delete operations',
    async (seed) => {
      const rand = random(seed);
      const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)]!;
      const movies = await Promise.all([insertMovie(), insertMovie(), insertMovie()]);
      const members = await Promise.all(Array.from({ length: 4 }, () => createUser()));
      const admin = await createUser({ role: 'admin' });
      const asUser = (id: string): AuthUser => ({ id, role: 'user' });
      const reviewIds: string[] = [];
      let conflicts = 0;

      for (let step = 1; step <= 50; step += 1) {
        const roll = rand();
        let label: string;
        if (roll < 0.5 || reviewIds.length === 0) {
          const movie = pick(movies);
          const { user } = pick(members);
          const rating = 1 + Math.floor(rand() * 5);
          label = `create movie=${movie.id} user=${user.id} rating=${rating}`;
          try {
            const created = await service.create(asUser(user.id), movie.id, { rating, text: 'x' });
            reviewIds.push(created.id);
          } catch (error) {
            if (!(error instanceof ConflictError)) throw error;
            conflicts += 1;
          }
        } else if (roll < 0.75) {
          const id = pick(reviewIds);
          const rating = 1 + Math.floor(rand() * 5);
          label = `update review=${id} rating=${rating}`;
          await service.update({ id: admin.user.id, role: 'admin' }, id, { rating });
        } else {
          const id = pick(reviewIds);
          label = `delete review=${id}`;
          await service.remove({ id: admin.user.id, role: 'admin' }, id);
          reviewIds.splice(reviewIds.indexOf(id), 1);
        }
        for (const movie of movies) {
          await expectConsistent(movie.id, `seed ${seed}, step ${step} (${label})`);
        }
      }
      expect(await ReviewModel.countDocuments(), `seed ${seed}`).toBe(reviewIds.length);
      expect(conflicts, `seed ${seed} should hit the one-review rule`).toBeGreaterThan(0);
    },
  );
});

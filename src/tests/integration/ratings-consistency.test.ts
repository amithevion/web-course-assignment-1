import type { AuthUser } from '../../common/auth_middleware';
import { getMovieRatings } from '../../contracts/registry';
import Movie from '../../models/movie_model';
import Review from '../../models/review_model';
import reviewController from '../../controllers/review_controller';
import { recalculateRating } from '../../services/review_service';
import {
  api,
  jwtHeader,
  createUser,
  insertMovie,
  setupTestDb,
  storedTotals,
  withContext,
} from '../helpers';

setupTestDb();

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
  it('scripted: create 4 and 2, edit 4 to 5, delete the 2, repeat review gets 400', async () => {
    const movie = await insertMovie();
    const first = await createUser();
    const second = await createUser();

    const post = (token: string, rating: number, text: string) =>
      api().post('/reviews').set(jwtHeader(token)).send({ movie: movie.id, rating, text });
    const a = await post(first.token, 4, 'a');
    const b = await post(second.token, 2, 'b');
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });

    await api()
      .put(`/reviews/${a.body._id}`)
      .set(jwtHeader(first.token))
      .send({ rating: 5 })
      .expect(200);
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 7, average: 3.5 });

    await api().delete(`/reviews/${b.body._id}`).set(jwtHeader(second.token)).expect(204);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });

    await post(first.token, 1, 'again').expect(400);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
    await expectConsistent(movie.id, 'scripted');
  });

  it('concurrent creates by different members all count', async () => {
    const movie = await insertMovie();
    const members = await Promise.all(Array.from({ length: 12 }, () => createUser()));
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

  it('recalculateRating rebuilds drifted totals from the reviews', async () => {
    const movie = await insertMovie();
    const members = await Promise.all([3, 5, 1].map(() => createUser()));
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

  it('recalculateRating of a movie without reviews gives 0, 0 and a null average', async () => {
    const movie = await insertMovie({ ratingCount: 4, ratingSum: 12, averageRating: 3 });
    await recalculateRating(movie.id);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it("reviews of one movie never change another movie's totals", async () => {
    const [a, b] = [await insertMovie(), await insertMovie()];
    const { user } = await createUser();
    await reviewController.createReview(
      { _id: user._id, role: 'user' },
      { movie: a.id, rating: 5, text: 'x' },
    );
    expect(await storedTotals(b.id)).toEqual({ count: 0, sum: 0, average: null });
    expect(await Movie.countDocuments({ ratingCount: 1 })).toBe(1);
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

import { reviewsController } from '../../controllers/reviews_controller';
import type { MovieRatings } from '../../contracts/ports';
import { ReviewModel } from '../../models/review_model';
import {
  recalculateRating,
  removeAllByMovie,
  removeAllByUser,
} from '../../services/review_service';
import * as userService from '../../services/user_service';
import { fakeRatings, restoreRatings, setupTestDb, useRatings } from '../helpers';

setupTestDb();

const MOVIE = 'a'.repeat(24);
const OTHER = 'c'.repeat(24);
const ALICE = '1'.repeat(24);
const BOB = '2'.repeat(24);
const ADMIN = '3'.repeat(24);

const alice = { id: ALICE, role: 'user' as const };
const bob = { id: BOB, role: 'user' as const };
const admin = { id: ADMIN, role: 'admin' as const };

/** Stored reviews, oldest first. */
const stored = () => ReviewModel.find().sort({ _id: 1 }).lean();
const create = (
  actor: typeof alice | typeof admin,
  movieId: string,
  rating: number,
  text: string,
) => reviewsController.createReview(actor, movieId, { rating, text });

let calls: ReturnType<typeof fakeRatings>['calls'];

beforeEach(() => {
  const fake = fakeRatings([MOVIE]);
  calls = fake.calls;
  useRatings(fake.ratings);
  jest.spyOn(userService, 'userNamesByIds').mockResolvedValue(new Map());
});

afterEach(() => {
  jest.restoreAllMocks();
  restoreRatings();
});

describe('recalculateRating', () => {
  it('rebuilds the totals from the reviews through setRatingTotals', async () => {
    await create(alice, MOVIE, 4, 'x');
    await create(bob, MOVIE, 2, 'y');
    const totals = await recalculateRating(MOVIE);
    expect(totals).toEqual({ count: 2, sum: 6 });
    expect(calls.set).toEqual([[MOVIE, 2, 6]]);
  });

  it('sets 0 and 0 when the movie has no reviews', async () => {
    await recalculateRating(MOVIE);
    expect(calls.set).toEqual([[MOVIE, 0, 0]]);
  });
});

describe('removeAllByMovie (E03-REQ-15)', () => {
  it('deletes every review of the movie, returns the count and rewrites the totals from what is left', async () => {
    await create(alice, MOVIE, 4, 'a');
    await create(bob, MOVIE, 2, 'b');
    await create(admin, MOVIE, 5, 'c');
    expect(await removeAllByMovie(MOVIE)).toBe(3);
    expect(await stored()).toEqual([]);
    expect(calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('returns 0 and touches no totals when the movie has no reviews', async () => {
    expect(await removeAllByMovie(MOVIE)).toBe(0);
    expect(calls.set).toEqual([]);
    expect(calls.delta).toEqual([]);
  });

  it('does not rewrite totals of a movie that no longer exists', async () => {
    const gone = 'd'.repeat(24);
    await ReviewModel.create({ movie: gone, user: ALICE, rating: 3, text: 'orphan' });
    expect(await removeAllByMovie(gone)).toBe(1);
    expect(calls.set).toEqual([]);
  });

  it('rebuilds the totals from what is left when exists() throws after the reviews are gone', async () => {
    const fake = fakeRatings([MOVIE]);
    let cascading = false;
    useRatings({
      ...fake.ratings,
      async exists(id) {
        if (cascading) throw new Error('movies store hiccup');
        return fake.ratings.exists(id);
      },
    });
    await create(alice, MOVIE, 4, 'a');
    await create(bob, MOVIE, 2, 'b');
    cascading = true;
    expect(await removeAllByMovie(MOVIE)).toBe(2);
    expect(await stored()).toEqual([]);
    expect(fake.calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('rebuilds the totals when exists() is a plain function that throws synchronously', async () => {
    const fake = fakeRatings([MOVIE]);
    let cascading = false;
    useRatings({
      ...fake.ratings,
      exists(id: string): Promise<boolean> {
        if (cascading) throw new Error('sync failure');
        return fake.ratings.exists(id);
      },
    } as MovieRatings);
    await create(alice, MOVIE, 4, 'a');
    cascading = true;
    expect(await removeAllByMovie(MOVIE)).toBe(1);
    expect(fake.calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('reports a failed rebuild after an exists() failure, once the reviews are deleted', async () => {
    const fake = fakeRatings([MOVIE]);
    let cascading = false;
    useRatings({
      ...fake.ratings,
      async exists(id) {
        if (cascading) throw new Error('exists down');
        return fake.ratings.exists(id);
      },
      async setRatingTotals() {
        throw new Error('rebuild down');
      },
    });
    await create(alice, MOVIE, 4, 'a');
    cascading = true;
    await expect(removeAllByMovie(MOVIE)).rejects.toThrow('rebuild down');
    expect(await stored()).toEqual([]);
  });
});

describe('removeAllByUser (E03-REQ-19)', () => {
  it('deletes each review of the user and subtracts exactly its own count and rating per movie', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    useRatings(fake.ratings);
    await create(alice, MOVIE, 4, 'a');
    await create(alice, OTHER, 2, 'b');
    await create(bob, MOVIE, 5, 'c');
    fake.calls.delta.length = 0;
    expect(await removeAllByUser(ALICE)).toBe(2);
    expect(fake.calls.delta.sort()).toEqual([
      [MOVIE, -1, -4],
      [OTHER, -1, -2],
    ]);
    expect((await stored()).map((r) => r.user.toHexString())).toEqual([BOB]);
  });

  it('returns 0 for a user without reviews', async () => {
    expect(await removeAllByUser(BOB)).toBe(0);
    expect(calls.delta).toEqual([]);
  });

  it('still deletes and counts a review whose movie no longer exists, without touching its totals', async () => {
    const gone = 'd'.repeat(24);
    await ReviewModel.create({ movie: gone, user: ALICE, rating: 3, text: 'orphan' });
    await create(alice, MOVIE, 5, 'live');
    calls.delta.length = 0;
    expect(await removeAllByUser(ALICE)).toBe(2);
    expect(calls.delta).toEqual([[MOVIE, -1, -5]]);
    expect(await stored()).toEqual([]);
  });

  it('repairs a movie by recalculation when its delta fails, and still deletes the rest', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let failed = false;
    useRatings({
      ...fake.ratings,
      async applyRatingDelta(id, count, sum) {
        if (id === MOVIE && count < 0 && !failed) {
          failed = true;
          throw new Error('movies store hiccup');
        }
        return fake.ratings.applyRatingDelta(id, count, sum);
      },
    });
    await create(alice, MOVIE, 4, 'a');
    await create(alice, OTHER, 2, 'b');
    expect(await removeAllByUser(ALICE)).toBe(2);
    expect(await stored()).toEqual([]);
    expect(fake.calls.delta).toContainEqual([OTHER, -1, -2]);
    expect(fake.calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('rebuilds a movie from its reviews when exists() throws after the review is gone, and continues', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let cascading = false;
    useRatings({
      ...fake.ratings,
      async exists(id) {
        if (cascading && id === MOVIE) throw new Error('movies store hiccup');
        return fake.ratings.exists(id);
      },
    });
    await create(alice, MOVIE, 4, 'a');
    await create(alice, OTHER, 2, 'b');
    await create(bob, MOVIE, 5, 'c');
    fake.calls.delta.length = 0;
    cascading = true;
    expect(await removeAllByUser(ALICE)).toBe(2);
    // Bob's review is the only one left on MOVIE, so its totals are rebuilt from it.
    expect(fake.calls.set).toEqual([[MOVIE, 1, 5]]);
    expect(fake.calls.delta).toEqual([[OTHER, -1, -2]]);
    expect((await stored()).map((r) => r.user.toHexString())).toEqual([BOB]);
  });

  it('rebuilds a movie when exists() is a plain function that throws synchronously, and continues', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let cascading = false;
    useRatings({
      ...fake.ratings,
      exists(id: string): Promise<boolean> {
        if (cascading && id === MOVIE) throw new Error('sync failure');
        return fake.ratings.exists(id);
      },
    } as MovieRatings);
    await create(alice, MOVIE, 4, 'a');
    await create(alice, OTHER, 2, 'b');
    await create(bob, MOVIE, 5, 'c');
    fake.calls.delta.length = 0;
    cascading = true;
    expect(await removeAllByUser(ALICE)).toBe(2);
    expect(fake.calls.set).toEqual([[MOVIE, 1, 5]]);
    expect(fake.calls.delta).toEqual([[OTHER, -1, -2]]);
    expect((await stored()).map((r) => r.user.toHexString())).toEqual([BOB]);
  });

  it('reports a failed rebuild after an exists() failure, once every review is deleted', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let cascading = false;
    useRatings({
      ...fake.ratings,
      async exists(id) {
        if (cascading) throw new Error('exists down');
        return fake.ratings.exists(id);
      },
      async setRatingTotals() {
        throw new Error('rebuild down');
      },
    });
    await create(alice, MOVIE, 4, 'a');
    await create(alice, OTHER, 2, 'b');
    cascading = true;
    await expect(removeAllByUser(ALICE)).rejects.toThrow('rebuild down');
    expect(await stored()).toEqual([]);
  });

  it('deletes every review even when the ratings port keeps failing, then reports the first failed repair', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    useRatings({
      ...fake.ratings,
      async applyRatingDelta(id, count, sum) {
        if (count < 0) throw new Error(`down for ${id}`);
        return fake.ratings.applyRatingDelta(id, count, sum);
      },
      async setRatingTotals() {
        throw new Error('still down');
      },
    });
    await create(alice, MOVIE, 4, 'a');
    await create(alice, OTHER, 2, 'b');
    await expect(removeAllByUser(ALICE)).rejects.toThrow('still down');
    expect(await stored()).toEqual([]);
  });
});

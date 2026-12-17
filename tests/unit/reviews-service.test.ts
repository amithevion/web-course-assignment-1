import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError } from '../../src/common/errors/index.js';
import type { MovieRatings } from '../../src/contracts/ports.js';
import { ALREADY_REVIEWED_MESSAGE } from '../../src/modules/reviews/review.messages.js';
import type {
  ReviewPatch,
  ReviewRecord,
  ReviewRepository,
} from '../../src/modules/reviews/review.repository.js';
import { createReviewService } from '../../src/modules/reviews/review.service.js';

const MOVIE = 'a'.repeat(24);
const ALICE = '1'.repeat(24);
const BOB = '2'.repeat(24);
const ADMIN = '3'.repeat(24);

function fakeRepository(): ReviewRepository & { rows: ReviewRecord[] } {
  const rows: ReviewRecord[] = [];
  let next = 0;
  return {
    rows,
    async create(input) {
      if (rows.some((r) => r.movieId === input.movieId && r.userId === input.userId)) {
        throw new ConflictError(ALREADY_REVIEWED_MESSAGE);
      }
      next += 1;
      const now = new Date(2026, 11, 17, 9, 0, next);
      const row: ReviewRecord = {
        id: String(next).padStart(24, '0'),
        movieId: input.movieId,
        userId: input.userId,
        rating: input.rating,
        text: input.text,
        createdAt: now,
        updatedAt: now,
      };
      rows.push(row);
      return row;
    },
    async findById(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    async listByMovie(movieId, { skip, limit }) {
      const all = rows.filter((r) => r.movieId === movieId).reverse();
      return { items: all.slice(skip, skip + limit), total: all.length };
    },
    async update(id, patch: ReviewPatch) {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      const previous = { ...row };
      Object.assign(row, patch);
      return { previous, current: { ...row } };
    },
    async remove(id) {
      const index = rows.findIndex((r) => r.id === id);
      if (index === -1) return null;
      return rows.splice(index, 1)[0]!;
    },
    async listByUser(userId, { skip, limit }) {
      const all = rows.filter((r) => r.userId === userId).reverse();
      return { items: all.slice(skip, skip + limit), total: all.length };
    },
    async removeAllByMovie(movieId) {
      const before = rows.length;
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        if (rows[index]!.movieId === movieId) rows.splice(index, 1);
      }
      return before - rows.length;
    },
    async removeOneByUser(userId) {
      const index = rows.findIndex((r) => r.userId === userId);
      return index === -1 ? null : rows.splice(index, 1)[0]!;
    },
    async totalsByMovie(movieId) {
      const own = rows.filter((r) => r.movieId === movieId);
      return { count: own.length, sum: own.reduce((total, r) => total + r.rating, 0) };
    },
  };
}

function fakeRatings(existing: string[] = [MOVIE]) {
  const calls: { delta: [string, number, number][]; set: [string, number, number][] } = {
    delta: [],
    set: [],
  };
  const ratings: MovieRatings = {
    async exists(id) {
      return existing.includes(id);
    },
    async applyRatingDelta(id, count, sum) {
      calls.delta.push([id, count, sum]);
    },
    async setRatingTotals(id, count, sum) {
      calls.set.push([id, count, sum]);
    },
  };
  return { ratings, calls };
}

const alice = { id: ALICE, role: 'user' as const };
const bob = { id: BOB, role: 'user' as const };
const admin = { id: ADMIN, role: 'admin' as const };

/** Author names by user id; an id that is not here is a deleted account. */
const NAMES = new Map([
  [ALICE, 'Alice A'],
  [BOB, 'Bob B'],
  [ADMIN, 'Ada Admin'],
]);
const lookups: string[][] = [];
const authorNames = async (ids: string[]) => {
  lookups.push(ids);
  return new Map(ids.filter((id) => NAMES.has(id)).map((id) => [id, NAMES.get(id)!]));
};

let repository: ReturnType<typeof fakeRepository>;
let calls: ReturnType<typeof fakeRatings>['calls'];
let service: ReturnType<typeof createReviewService>;

beforeEach(() => {
  repository = fakeRepository();
  lookups.length = 0;
  const fake = fakeRatings();
  calls = fake.calls;
  service = createReviewService({ repository, ratings: () => fake.ratings, authorNames });
});

describe('create', () => {
  it('E03-REQ-01, E03-REQ-11: stores the review, returns its DTO and adds 1 and the rating', async () => {
    const dto = await service.create(alice, MOVIE, { rating: 4, text: 'Good' });
    expect(dto).toMatchObject({
      movieId: MOVIE,
      user: { id: ALICE, name: 'Alice A' },
      rating: 4,
      text: 'Good',
    });
    expect(calls.delta).toEqual([[MOVIE, 1, 4]]);
    expect(repository.rows).toHaveLength(1);
  });

  it('E03-REQ-04: a missing movie gives 404 and writes nothing', async () => {
    const error = await service
      .create(alice, 'b'.repeat(24), { rating: 4, text: 'x' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe('Movie not found.');
    expect(repository.rows).toHaveLength(0);
    expect(calls.delta).toEqual([]);
  });

  it('E03-REQ-05: a second review gives 409 and leaves the totals alone', async () => {
    await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    await expect(service.create(alice, MOVIE, { rating: 1, text: 'y' })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(calls.delta).toEqual([[MOVIE, 1, 4]]);
  });
});

describe('list and get', () => {
  it('E03-REQ-04: list of an unknown movie is 404', async () => {
    await expect(
      service.list('b'.repeat(24), { page: 1, limit: 20, skip: 0 }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('E03-REQ-06: lists a Page of DTOs newest first', async () => {
    await service.create(alice, MOVIE, { rating: 1, text: 'first' });
    await service.create(bob, MOVIE, { rating: 2, text: 'second' });
    const page = await service.list(MOVIE, { page: 1, limit: 1, skip: 0 });
    expect(page.data.map((r) => r.text)).toEqual(['second']);
    expect(page.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    const empty = await service.list(MOVIE, { page: 3, limit: 1, skip: 2 });
    expect(empty.data).toEqual([]);
    expect(empty.meta.total).toBe(2);
  });

  it('E03-REQ-07: get returns the DTO or 404 "Review not found."', async () => {
    const created = await service.create(alice, MOVIE, { rating: 3, text: 'x' });
    expect(await service.get(created.id)).toEqual(created);
    const error = await service.get('9'.repeat(24)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe('Review not found.');
  });
});

describe('author names', () => {
  it('resolves every author once per call through the injected lookup', async () => {
    await service.create(alice, MOVIE, { rating: 1, text: 'a' });
    await service.create(bob, MOVIE, { rating: 2, text: 'b' });
    await service.create(admin, MOVIE, { rating: 3, text: 'c' });
    lookups.length = 0;
    const page = await service.list(MOVIE, { page: 1, limit: 20, skip: 0 });
    expect(page.data.map((r) => r.user.name)).toEqual(['Ada Admin', 'Bob B', 'Alice A']);
    expect(lookups).toHaveLength(1);
    expect([...lookups[0]!].sort()).toEqual([ALICE, BOB, ADMIN].sort());
  });

  it('shows "Deleted user" when the author account is gone', async () => {
    const ghost = { id: '4'.repeat(24), role: 'user' as const };
    const { id } = await service.create(ghost, MOVIE, { rating: 3, text: 'orphan' });
    expect((await service.get(id)).user).toEqual({ id: ghost.id, name: 'Deleted user' });
    const page = await service.list(MOVIE, { page: 1, limit: 20, skip: 0 });
    expect(page.data[0]?.user.name).toBe('Deleted user');
  });

  it('skips the lookup for an empty page', async () => {
    lookups.length = 0;
    await service.list(MOVIE, { page: 1, limit: 20, skip: 0 });
    expect(lookups).toEqual([]);
  });

  it('names the author in the update response', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    expect((await service.update(admin, id, { text: 'y' })).user.name).toBe('Alice A');
  });
});

describe('update', () => {
  it('E03-REQ-08, E03-REQ-12: the author changes the rating; the sum moves by the difference', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const dto = await service.update(alice, id, { rating: 5 });
    expect(dto).toMatchObject({ rating: 5, text: 'x' });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
    await service.update(alice, id, { rating: 2 });
    expect(calls.delta[1]).toEqual([MOVIE, 0, -3]);
  });

  it('a text-only edit or an unchanged rating does not touch the totals', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    await service.update(alice, id, { text: 'y' });
    await service.update(alice, id, { rating: 4 });
    expect(calls.delta).toEqual([]);
  });

  it("E03-REQ-08: an admin may edit anyone's review", async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    expect(await service.update(admin, id, { text: 'moderated' })).toMatchObject({
      text: 'moderated',
    });
  });

  it('E03-REQ-10: another member gets 403 and nothing changes', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const error = await service.update(bob, id, { rating: 1 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenError);
    expect((error as Error).message).toBe("Only the review's author or an admin can change it.");
    expect(repository.rows[0]?.rating).toBe(4);
    expect(calls.delta).toEqual([]);
  });

  it('AD-5: an unknown review gives 404 before any permission check', async () => {
    await expect(service.update(bob, '9'.repeat(24), { rating: 1 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('uses the stored previous rating for the delta when the review changed after the read', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const realUpdate = repository.update.bind(repository);
    // Another request changes the rating between this request's read and its write.
    repository.update = async (reviewId, patch) => {
      repository.rows[0]!.rating = 2;
      return realUpdate(reviewId, patch);
    };
    await service.update(alice, id, { rating: 5 });
    expect(calls.delta).toEqual([[MOVIE, 0, 3]]);
  });

  it('does not take the delta from the re-read review, which a later request may have changed', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const realUpdate = repository.update.bind(repository);
    repository.update = async (reviewId, patch) => {
      const result = await realUpdate(reviewId, patch);
      return { previous: result!.previous, current: { ...result!.current!, rating: 1 } };
    };
    await service.update(alice, id, { rating: 5 });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
  });

  it('gives 404 when the review vanished before the write matched anything', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    repository.update = async () => null;
    calls.delta.length = 0;
    await expect(service.update(alice, id, { rating: 1 })).rejects.toBeInstanceOf(NotFoundError);
    expect(calls.delta).toEqual([]);
  });

  it('INV-5: a delete between the write and the re-read still applies the delta, then gives 404', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const realUpdate = repository.update.bind(repository);
    repository.update = async (reviewId, patch) => {
      const result = await realUpdate(reviewId, patch);
      // A DELETE removes the review right after the update matched it.
      repository.rows.length = 0;
      return { previous: result!.previous, current: null };
    };
    await expect(service.update(alice, id, { rating: 5 })).rejects.toBeInstanceOf(NotFoundError);
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
  });
});

describe('remove', () => {
  it('E03-REQ-09, E03-REQ-13: the author deletes; count -1 and sum minus the rating', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    await service.remove(alice, id);
    expect(repository.rows).toHaveLength(0);
    expect(calls.delta).toEqual([[MOVIE, -1, -4]]);
  });

  it("E03-REQ-09: an admin may delete anyone's review", async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 2, text: 'x' });
    await service.remove(admin, id);
    expect(repository.rows).toHaveLength(0);
  });

  it('E03-REQ-10: another member gets 403 with the delete message', async () => {
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    const error = await service.remove(bob, id).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenError);
    expect((error as Error).message).toBe("Only the review's author or an admin can delete it.");
    expect(repository.rows).toHaveLength(1);
  });

  it('gives 404 for an unknown review, and when it was deleted by a racing request', async () => {
    await expect(service.remove(alice, '9'.repeat(24))).rejects.toBeInstanceOf(NotFoundError);
    const { id } = await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    repository.remove = async () => null;
    calls.delta.length = 0;
    await expect(service.remove(alice, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(calls.delta).toEqual([]);
  });
});

describe('recalculateRating', () => {
  it('rebuilds the totals from the reviews through setRatingTotals', async () => {
    await service.create(alice, MOVIE, { rating: 4, text: 'x' });
    await service.create(bob, MOVIE, { rating: 2, text: 'y' });
    const totals = await service.recalculateRating(MOVIE);
    expect(totals).toEqual({ count: 2, sum: 6 });
    expect(calls.set).toEqual([[MOVIE, 2, 6]]);
  });

  it('sets 0 and 0 when the movie has no reviews', async () => {
    await service.recalculateRating(MOVIE);
    expect(calls.set).toEqual([[MOVIE, 0, 0]]);
  });
});

describe('listByUser (E03-REQ-16)', () => {
  it("lists only the caller's reviews as a Page, newest first, naming the author", async () => {
    const other = 'c'.repeat(24);
    const fake = fakeRatings([MOVIE, other]);
    const svc = createReviewService({ repository, ratings: () => fake.ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 1, text: 'first' });
    await svc.create(bob, MOVIE, { rating: 2, text: 'not mine' });
    await svc.create(alice, other, { rating: 3, text: 'second' });
    const page = await svc.listByUser(ALICE, { page: 1, limit: 20, skip: 0 });
    expect(page.data.map((r) => r.text)).toEqual(['second', 'first']);
    expect(page.data.every((r) => r.user.name === 'Alice A')).toBe(true);
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
  });

  it('a member without reviews gets an empty page and no name lookup', async () => {
    lookups.length = 0;
    const page = await service.listByUser(BOB, { page: 1, limit: 20, skip: 0 });
    expect(page).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    expect(lookups).toEqual([]);
  });
});

describe('removeAllByMovie (E03-REQ-15)', () => {
  it('deletes every review of the movie, returns the count and rewrites the totals from what is left', async () => {
    await service.create(alice, MOVIE, { rating: 4, text: 'a' });
    await service.create(bob, MOVIE, { rating: 2, text: 'b' });
    await service.create(admin, MOVIE, { rating: 5, text: 'c' });
    expect(await service.removeAllByMovie(MOVIE)).toBe(3);
    expect(repository.rows).toEqual([]);
    expect(calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('returns 0 and touches no totals when the movie has no reviews', async () => {
    expect(await service.removeAllByMovie(MOVIE)).toBe(0);
    expect(calls.set).toEqual([]);
    expect(calls.delta).toEqual([]);
  });

  it('does not rewrite totals of a movie that no longer exists', async () => {
    const gone = 'd'.repeat(24);
    const fake = fakeRatings([MOVIE]);
    const svc = createReviewService({ repository, ratings: () => fake.ratings, authorNames });
    await repository.create({ movieId: gone, userId: ALICE, rating: 3, text: 'orphan' });
    expect(await svc.removeAllByMovie(gone)).toBe(1);
    expect(fake.calls.set).toEqual([]);
  });

  it('rebuilds the totals from what is left when exists() throws after the reviews are gone', async () => {
    const fake = fakeRatings([MOVIE]);
    let cascading = false;
    const ratings: MovieRatings = {
      ...fake.ratings,
      async exists(id) {
        if (cascading) throw new Error('movies store hiccup');
        return fake.ratings.exists(id);
      },
    };
    const svc = createReviewService({ repository, ratings: () => ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(bob, MOVIE, { rating: 2, text: 'b' });
    cascading = true;
    expect(await svc.removeAllByMovie(MOVIE)).toBe(2);
    expect(repository.rows).toEqual([]);
    expect(fake.calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('rebuilds the totals when exists() is a plain function that throws synchronously', async () => {
    const fake = fakeRatings([MOVIE]);
    let cascading = false;
    const ratings = {
      ...fake.ratings,
      exists(id: string): Promise<boolean> {
        if (cascading) throw new Error('sync failure');
        return fake.ratings.exists(id);
      },
    } as MovieRatings;
    const svc = createReviewService({ repository, ratings: () => ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    cascading = true;
    expect(await svc.removeAllByMovie(MOVIE)).toBe(1);
    expect(fake.calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('reports a failed rebuild after an exists() failure, once the reviews are deleted', async () => {
    const fake = fakeRatings([MOVIE]);
    let cascading = false;
    const down: MovieRatings = {
      ...fake.ratings,
      async exists(id) {
        if (cascading) throw new Error('exists down');
        return fake.ratings.exists(id);
      },
      async setRatingTotals() {
        throw new Error('rebuild down');
      },
    };
    const svc = createReviewService({ repository, ratings: () => down, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    cascading = true;
    await expect(svc.removeAllByMovie(MOVIE)).rejects.toThrow('rebuild down');
    expect(repository.rows).toEqual([]);
  });
});

describe('removeAllByUser (E03-REQ-19)', () => {
  const OTHER = 'c'.repeat(24);

  it('deletes each review of the user and subtracts exactly its own count and rating per movie', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    const svc = createReviewService({ repository, ratings: () => fake.ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(alice, OTHER, { rating: 2, text: 'b' });
    await svc.create(bob, MOVIE, { rating: 5, text: 'c' });
    fake.calls.delta.length = 0;
    expect(await svc.removeAllByUser(ALICE)).toBe(2);
    expect(fake.calls.delta.sort()).toEqual([
      [MOVIE, -1, -4],
      [OTHER, -1, -2],
    ]);
    expect(repository.rows.map((r) => r.userId)).toEqual([BOB]);
  });

  it('returns 0 for a user without reviews', async () => {
    expect(await service.removeAllByUser(BOB)).toBe(0);
    expect(calls.delta).toEqual([]);
  });

  it('still deletes and counts a review whose movie no longer exists, without touching its totals', async () => {
    const gone = 'd'.repeat(24);
    await repository.create({ movieId: gone, userId: ALICE, rating: 3, text: 'orphan' });
    await service.create(alice, MOVIE, { rating: 5, text: 'live' });
    calls.delta.length = 0;
    expect(await service.removeAllByUser(ALICE)).toBe(2);
    expect(calls.delta).toEqual([[MOVIE, -1, -5]]);
    expect(repository.rows).toEqual([]);
  });

  it('repairs a movie by recalculation when its delta fails, and still deletes the rest', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let failed = false;
    const ratings: MovieRatings = {
      ...fake.ratings,
      async applyRatingDelta(id, count, sum) {
        if (id === MOVIE && count < 0 && !failed) {
          failed = true;
          throw new Error('movies store hiccup');
        }
        return fake.ratings.applyRatingDelta(id, count, sum);
      },
    };
    const svc = createReviewService({ repository, ratings: () => ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(alice, OTHER, { rating: 2, text: 'b' });
    expect(await svc.removeAllByUser(ALICE)).toBe(2);
    expect(repository.rows).toEqual([]);
    expect(fake.calls.delta).toContainEqual([OTHER, -1, -2]);
    expect(fake.calls.set).toEqual([[MOVIE, 0, 0]]);
  });

  it('rebuilds a movie from its reviews when exists() throws after the review is gone, and continues', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let cascading = false;
    const ratings: MovieRatings = {
      ...fake.ratings,
      async exists(id) {
        if (cascading && id === MOVIE) throw new Error('movies store hiccup');
        return fake.ratings.exists(id);
      },
    };
    const svc = createReviewService({ repository, ratings: () => ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(alice, OTHER, { rating: 2, text: 'b' });
    await svc.create(bob, MOVIE, { rating: 5, text: 'c' });
    fake.calls.delta.length = 0;
    cascading = true;
    expect(await svc.removeAllByUser(ALICE)).toBe(2);
    // Bob's review is the only one left on MOVIE, so its totals are rebuilt from it.
    expect(fake.calls.set).toEqual([[MOVIE, 1, 5]]);
    expect(fake.calls.delta).toEqual([[OTHER, -1, -2]]);
    expect(repository.rows.map((r) => r.userId)).toEqual([BOB]);
  });

  it('rebuilds a movie when exists() is a plain function that throws synchronously, and continues', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let cascading = false;
    const ratings = {
      ...fake.ratings,
      exists(id: string): Promise<boolean> {
        if (cascading && id === MOVIE) throw new Error('sync failure');
        return fake.ratings.exists(id);
      },
    } as MovieRatings;
    const svc = createReviewService({ repository, ratings: () => ratings, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(alice, OTHER, { rating: 2, text: 'b' });
    await svc.create(bob, MOVIE, { rating: 5, text: 'c' });
    fake.calls.delta.length = 0;
    cascading = true;
    expect(await svc.removeAllByUser(ALICE)).toBe(2);
    expect(fake.calls.set).toEqual([[MOVIE, 1, 5]]);
    expect(fake.calls.delta).toEqual([[OTHER, -1, -2]]);
    expect(repository.rows.map((r) => r.userId)).toEqual([BOB]);
  });

  it('reports a failed rebuild after an exists() failure, once every review is deleted', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    let cascading = false;
    const down: MovieRatings = {
      ...fake.ratings,
      async exists(id) {
        if (cascading) throw new Error('exists down');
        return fake.ratings.exists(id);
      },
      async setRatingTotals() {
        throw new Error('rebuild down');
      },
    };
    const svc = createReviewService({ repository, ratings: () => down, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(alice, OTHER, { rating: 2, text: 'b' });
    cascading = true;
    await expect(svc.removeAllByUser(ALICE)).rejects.toThrow('rebuild down');
    expect(repository.rows).toEqual([]);
  });

  it('deletes every review even when the ratings port keeps failing, then reports the first failed repair', async () => {
    const fake = fakeRatings([MOVIE, OTHER]);
    const down: MovieRatings = {
      ...fake.ratings,
      async applyRatingDelta(id, count, sum) {
        if (count < 0) throw new Error(`down for ${id}`);
        return fake.ratings.applyRatingDelta(id, count, sum);
      },
      async setRatingTotals() {
        throw new Error('still down');
      },
    };
    const svc = createReviewService({ repository, ratings: () => down, authorNames });
    await svc.create(alice, MOVIE, { rating: 4, text: 'a' });
    await svc.create(alice, OTHER, { rating: 2, text: 'b' });
    await expect(svc.removeAllByUser(ALICE)).rejects.toThrow('still down');
    expect(repository.rows).toEqual([]);
  });
});

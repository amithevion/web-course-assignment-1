import { ConflictError, ForbiddenError, NotFoundError } from '../../common/errors';
import { reviewsController } from '../../controllers/reviews_controller';
import { ReviewModel } from '../../models/review_model';
import * as userService from '../../services/user_service';
import { restoreRatings, setupTestDb, useRatings, fakeRatings } from '../helpers';

setupTestDb();

const MOVIE = 'a'.repeat(24);
const ALICE = '1'.repeat(24);
const BOB = '2'.repeat(24);
const ADMIN = '3'.repeat(24);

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

let calls: ReturnType<typeof fakeRatings>['calls'];
const controller = reviewsController;

/** Stored reviews, oldest first. */
const stored = () => ReviewModel.find().sort({ _id: 1 }).lean();
const firstPage = { page: 1, limit: 20, skip: 0 };

beforeEach(() => {
  lookups.length = 0;
  const fake = fakeRatings([MOVIE]);
  calls = fake.calls;
  useRatings(fake.ratings);
  jest.spyOn(userService, 'userNamesByIds').mockImplementation(async (ids: string[]) => {
    lookups.push(ids);
    return new Map(ids.filter((id) => NAMES.has(id)).map((id) => [id, NAMES.get(id)!]));
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  restoreRatings();
});

/**
 * Another request touches the database between this request's read and its write: `before` runs
 * first, then the real update, then `after`.
 */
function aroundUpdate(before: () => Promise<unknown>, after: () => Promise<unknown>) {
  const real = ReviewModel.findByIdAndUpdate.bind(ReviewModel);
  jest.spyOn(ReviewModel, 'findByIdAndUpdate').mockImplementation(((...args: unknown[]) =>
    (async () => {
      await before();
      const result = await (real as (...a: unknown[]) => Promise<unknown>)(...args);
      await after();
      return result;
    })()) as never);
}

describe('create', () => {
  it('E03-REQ-01, E03-REQ-11: stores the review, returns its DTO and adds 1 and the rating', async () => {
    const dto = await controller.createReview(alice, MOVIE, { rating: 4, text: 'Good' });
    expect(dto).toMatchObject({
      movieId: MOVIE,
      user: { id: ALICE, name: 'Alice A' },
      rating: 4,
      text: 'Good',
    });
    expect(calls.delta).toEqual([[MOVIE, 1, 4]]);
    expect(await stored()).toHaveLength(1);
  });

  it('E03-REQ-04: a missing movie gives 404 and writes nothing', async () => {
    const error = await controller
      .createReview(alice, 'b'.repeat(24), { rating: 4, text: 'x' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe('Movie not found.');
    expect(await stored()).toHaveLength(0);
    expect(calls.delta).toEqual([]);
  });

  it('E03-REQ-05: a second review gives 409 and leaves the totals alone', async () => {
    await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    await expect(
      controller.createReview(alice, MOVIE, { rating: 1, text: 'y' }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(calls.delta).toEqual([[MOVIE, 1, 4]]);
  });
});

describe('list and get', () => {
  it('E03-REQ-04: list of an unknown movie is 404', async () => {
    await expect(controller.listByMovie('b'.repeat(24), firstPage)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('E03-REQ-06: lists a Page of DTOs newest first', async () => {
    await controller.createReview(alice, MOVIE, { rating: 1, text: 'first' });
    await controller.createReview(bob, MOVIE, { rating: 2, text: 'second' });
    const page = await controller.listByMovie(MOVIE, { page: 1, limit: 1, skip: 0 });
    expect(page.data.map((r) => r.text)).toEqual(['second']);
    expect(page.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    const empty = await controller.listByMovie(MOVIE, { page: 3, limit: 1, skip: 2 });
    expect(empty.data).toEqual([]);
    expect(empty.meta.total).toBe(2);
  });

  it('E03-REQ-07: get returns the DTO or 404 "Review not found."', async () => {
    const created = await controller.createReview(alice, MOVIE, { rating: 3, text: 'x' });
    expect(await controller.getReview(created.id)).toEqual(created);
    const error = await controller.getReview('9'.repeat(24)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe('Review not found.');
  });
});

describe('author names', () => {
  it('resolves every author once per call through the user service', async () => {
    await controller.createReview(alice, MOVIE, { rating: 1, text: 'a' });
    await controller.createReview(bob, MOVIE, { rating: 2, text: 'b' });
    await controller.createReview(admin, MOVIE, { rating: 3, text: 'c' });
    lookups.length = 0;
    const page = await controller.listByMovie(MOVIE, firstPage);
    expect(page.data.map((r) => r.user.name)).toEqual(['Ada Admin', 'Bob B', 'Alice A']);
    expect(lookups).toHaveLength(1);
    expect([...lookups[0]!].sort()).toEqual([ALICE, BOB, ADMIN].sort());
  });

  it('shows "Deleted user" when the author account is gone', async () => {
    const ghost = { id: '4'.repeat(24), role: 'user' as const };
    const { id } = await controller.createReview(ghost, MOVIE, { rating: 3, text: 'orphan' });
    expect((await controller.getReview(id)).user).toEqual({ id: ghost.id, name: 'Deleted user' });
    const page = await controller.listByMovie(MOVIE, firstPage);
    expect(page.data[0]?.user.name).toBe('Deleted user');
  });

  it('skips the lookup for an empty page', async () => {
    lookups.length = 0;
    await controller.listByMovie(MOVIE, firstPage);
    expect(lookups).toEqual([]);
  });

  it('names the author in the update response', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    expect((await controller.updateReview(admin, id, { text: 'y' })).user.name).toBe('Alice A');
  });
});

describe('update', () => {
  it('E03-REQ-08, E03-REQ-12: the author changes the rating; the sum moves by the difference', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const dto = await controller.updateReview(alice, id, { rating: 5 });
    expect(dto).toMatchObject({ rating: 5, text: 'x' });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
    await controller.updateReview(alice, id, { rating: 2 });
    expect(calls.delta[1]).toEqual([MOVIE, 0, -3]);
  });

  it('a text-only edit or an unchanged rating does not touch the totals', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    await controller.updateReview(alice, id, { text: 'y' });
    await controller.updateReview(alice, id, { rating: 4 });
    expect(calls.delta).toEqual([]);
  });

  it("E03-REQ-08: an admin may edit anyone's review", async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    expect(await controller.updateReview(admin, id, { text: 'moderated' })).toMatchObject({
      text: 'moderated',
    });
  });

  it('E03-REQ-10: another member gets 403 and nothing changes', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    const error = await controller.updateReview(bob, id, { rating: 1 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenError);
    expect((error as Error).message).toBe("Only the review's author or an admin can change it.");
    expect((await stored())[0]?.rating).toBe(4);
    expect(calls.delta).toEqual([]);
  });

  it('AD-5: an unknown review gives 404 before any permission check', async () => {
    await expect(
      controller.updateReview(bob, '9'.repeat(24), { rating: 1 }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('uses the stored previous rating for the delta when the review changed after the read', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    // Another request changes the rating between this request's read and its write.
    aroundUpdate(
      () => ReviewModel.updateOne({}, { rating: 2 }),
      async () => undefined,
    );
    await controller.updateReview(alice, id, { rating: 5 });
    expect(calls.delta).toEqual([[MOVIE, 0, 3]]);
  });

  it('does not take the delta from the re-read review, which a later request may have changed', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    aroundUpdate(
      async () => undefined,
      () => ReviewModel.updateOne({}, { rating: 1 }),
    );
    await controller.updateReview(alice, id, { rating: 5 });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
  });

  it('gives 404 when the review vanished before the write matched anything', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    jest.spyOn(ReviewModel, 'findByIdAndUpdate').mockResolvedValue(null as never);
    calls.delta.length = 0;
    await expect(controller.updateReview(alice, id, { rating: 1 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(calls.delta).toEqual([]);
  });

  it('INV-5: a delete between the write and the re-read still applies the delta, then gives 404', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    // A DELETE removes the review right after the update matched it.
    aroundUpdate(
      async () => undefined,
      () => ReviewModel.deleteMany({}),
    );
    await expect(controller.updateReview(alice, id, { rating: 5 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
  });
});

describe('remove', () => {
  it('E03-REQ-09, E03-REQ-13: the author deletes; count -1 and sum minus the rating', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    calls.delta.length = 0;
    await controller.removeReview(alice, id);
    expect(await stored()).toHaveLength(0);
    expect(calls.delta).toEqual([[MOVIE, -1, -4]]);
  });

  it("E03-REQ-09: an admin may delete anyone's review", async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 2, text: 'x' });
    await controller.removeReview(admin, id);
    expect(await stored()).toHaveLength(0);
  });

  it('E03-REQ-10: another member gets 403 with the delete message', async () => {
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    const error = await controller.removeReview(bob, id).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenError);
    expect((error as Error).message).toBe("Only the review's author or an admin can delete it.");
    expect(await stored()).toHaveLength(1);
  });

  it('gives 404 for an unknown review, and when it was deleted by a racing request', async () => {
    await expect(controller.removeReview(alice, '9'.repeat(24))).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const { id } = await controller.createReview(alice, MOVIE, { rating: 4, text: 'x' });
    jest.spyOn(ReviewModel, 'findByIdAndDelete').mockResolvedValue(null as never);
    calls.delta.length = 0;
    await expect(controller.removeReview(alice, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(calls.delta).toEqual([]);
  });
});

describe('listByUser (E03-REQ-16)', () => {
  it("lists only the caller's reviews as a Page, newest first, naming the author", async () => {
    const other = 'c'.repeat(24);
    useRatings(fakeRatings([MOVIE, other]).ratings);
    await controller.createReview(alice, MOVIE, { rating: 1, text: 'first' });
    await controller.createReview(bob, MOVIE, { rating: 2, text: 'not mine' });
    await controller.createReview(alice, other, { rating: 3, text: 'second' });
    const page = await controller.listByUser(ALICE, firstPage);
    expect(page.data.map((r) => r.text)).toEqual(['second', 'first']);
    expect(page.data.every((r) => r.user.name === 'Alice A')).toBe(true);
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
  });

  it('a member without reviews gets an empty page and no name lookup', async () => {
    lookups.length = 0;
    const page = await controller.listByUser(BOB, firstPage);
    expect(page).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    expect(lookups).toEqual([]);
  });
});

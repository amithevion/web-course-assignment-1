import { Request, Response } from 'express';
import { getMovieRatings, defaultMovieRatings, setMovieRatings } from '../../contracts/registry';
import reviewController from '../../controllers/review_controller';
import { MovieRatings } from '../../contracts/ports';
import Review from '../../models/review_model';
import mongoose from 'mongoose';
import appPromise from '../../app';

beforeAll(async () => {
  await appPromise;
  await Promise.all([Review.init()]);
  await Promise.all([Review.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([Review.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

/** A recording `MovieRatings` for tests that need no movie in the database. */
function fakeRatings(existing: string[]) {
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

const MOVIE = 'a'.repeat(24);
const ALICE = '1'.repeat(24);
const BOB = '2'.repeat(24);
const ADMIN = '3'.repeat(24);

const alice = { _id: ALICE, role: 'user' as const };
const bob = { _id: BOB, role: 'user' as const };
const admin = { _id: ADMIN, role: 'admin' as const };

let calls: ReturnType<typeof fakeRatings>['calls'];
const controller = reviewController;

/** Stored reviews, oldest first. */
const stored = () => Review.find().sort({ _id: 1 }).lean();

/** createReview with the movie in the input, as the body of POST /reviews has it. */
const create = (actor: typeof alice, movie: string, rating: number, text: string) =>
  controller.createReview(actor, { movie, rating, text });

/** The review a rule answers with; a refusal fails the test. */
async function made<T>(result: Promise<{ value: T } | { error: string; status: number }>) {
  const outcome = await result;
  if ('error' in outcome) throw new Error(`${outcome.status} ${outcome.error}`);
  return outcome.value;
}

/** A review created for the test, as the stored document. */
const created = (actor: typeof alice, movie: string, rating: number, text: string) =>
  made(create(actor, movie, rating, text));

/** Runs a handler with a fake request and response and returns what it sent. */
async function send(
  handler: (req: Request, res: Response) => Promise<void>,
  req: { query?: object; params?: object; body?: object; user?: typeof alice },
) {
  const sent = { status: 0, body: undefined as unknown, ended: false };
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
    end() {
      sent.ended = true;
      return res;
    },
  };
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  await handler({ query: {}, params: {}, body: {}, ...req } as Request, res as unknown as Response);
  log.mockRestore();
  return sent;
}

beforeEach(() => {
  const fake = fakeRatings([MOVIE]);
  calls = fake.calls;
  setMovieRatings(fake.ratings);
});

afterEach(() => {
  jest.restoreAllMocks();
  setMovieRatings(defaultMovieRatings);
});

/**
 * Another request touches the database between this request's read and its write: `before` runs
 * first, then the real update, then `after`.
 */
function aroundUpdate(before: () => Promise<unknown>, after: () => Promise<unknown>) {
  const real = Review.findByIdAndUpdate.bind(Review);
  jest.spyOn(Review, 'findByIdAndUpdate').mockImplementation(((...args: unknown[]) =>
    (async () => {
      await before();
      const result = await (real as (...a: unknown[]) => Promise<unknown>)(...args);
      await after();
      return result;
    })()) as never);
}

describe('create', () => {
  test('E03-REQ-01, E03-REQ-11: stores the review, returns the document and adds 1 and the rating', async () => {
    const doc = await created(alice, MOVIE, 4, 'Good');
    expect(doc).toMatchObject({ rating: 4, text: 'Good' });
    expect(String(doc.movie)).toBe(MOVIE);
    expect(String(doc.user)).toBe(ALICE);
    expect(calls.delta).toEqual([[MOVIE, 1, 4]]);
    expect(await stored()).toHaveLength(1);
  });

  test('E03-REQ-04: a missing movie is a 404 failure and writes nothing', async () => {
    expect(await create(alice, 'b'.repeat(24), 4, 'x')).toEqual({
      error: 'Movie not found.',
      status: 404,
    });
    expect(await stored()).toHaveLength(0);
    expect(calls.delta).toEqual([]);
  });

  test('E03-REQ-05: a second review is a 400 failure and leaves the totals alone', async () => {
    await create(alice, MOVIE, 4, 'x');
    expect(await create(alice, MOVIE, 1, 'y')).toEqual({
      error: 'You have already reviewed this movie.',
      status: 400,
    });
    expect(calls.delta).toEqual([[MOVIE, 1, 4]]);
  });

  test('a save error that is not a duplicate is thrown to the handler, not turned into a refusal', async () => {
    const failure = new Error('database down');
    jest.spyOn(Review.prototype, 'save').mockRejectedValueOnce(failure);
    await expect(create(alice, MOVIE, 4, 'x')).rejects.toBe(failure);
    expect(calls.delta).toEqual([]);
  });

  test('post sends 201 with the document, takes the author from req.user and 404s an unknown movie', async () => {
    const ok = await send(controller.post.bind(controller), {
      body: { movie: MOVIE, rating: 3, text: 'Fine' },
      user: alice,
    });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ rating: 3, text: 'Fine' });
    expect(String((ok.body as { user: unknown }).user)).toBe(ALICE);
    const missing = await send(controller.post.bind(controller), {
      body: { movie: 'b'.repeat(24), rating: 3, text: 'Fine' },
      user: bob,
    });
    expect(missing).toMatchObject({
      status: 404,
      body: { status: 'fail', message: 'Movie not found.' },
    });
  });
});

describe('list and get', () => {
  test('E03-REQ-04: list with ?movie= of an unknown movie is 404', async () => {
    const sent = await send(controller.getAll.bind(controller), {
      query: { movie: 'b'.repeat(24) },
    });
    expect(sent).toMatchObject({
      status: 404,
      body: { status: 'fail', message: 'Movie not found.' },
    });
  });

  test('E03-REQ-06: lists an array of documents, newest first', async () => {
    await create(alice, MOVIE, 1, 'first');
    await create(bob, MOVIE, 2, 'second');
    const sent = await send(controller.getAll.bind(controller), { query: { movie: MOVIE } });
    expect(sent.status).toBe(200);
    expect((sent.body as { text: string }[]).map((r) => r.text)).toEqual(['second', 'first']);
  });

  test('E03-REQ-07: get returns the document or 404 "Review not found."', async () => {
    const doc = await created(alice, MOVIE, 3, 'x');
    const found = await send(controller.getById.bind(controller), { params: { id: doc.id } });
    expect(found.status).toBe(200);
    expect(JSON.parse(JSON.stringify(found.body))).toEqual(JSON.parse(JSON.stringify(doc)));
    const missing = await send(controller.getById.bind(controller), {
      params: { id: '9'.repeat(24) },
    });
    expect(missing).toMatchObject({
      status: 404,
      body: { status: 'fail', message: 'Review not found.' },
    });
  });
});

describe('update', () => {
  test('E03-REQ-08, E03-REQ-12: the author changes the rating; the sum moves by the difference', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    const doc = await made(controller.updateReview(alice, id, { rating: 5 }));
    expect(doc).toMatchObject({ rating: 5, text: 'x' });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
    await controller.updateReview(alice, id, { rating: 2 });
    expect(calls.delta[1]).toEqual([MOVIE, 0, -3]);
  });

  test('a text-only edit or an unchanged rating does not touch the totals', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    await controller.updateReview(alice, id, { text: 'y' });
    await controller.updateReview(alice, id, { rating: 4 });
    expect(calls.delta).toEqual([]);
  });

  test("E03-REQ-08: an admin may edit anyone's review", async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    expect(await made(controller.updateReview(admin, id, { text: 'moderated' }))).toMatchObject({
      text: 'moderated',
    });
  });

  test('E03-REQ-10: another member is a 403 failure and nothing changes', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    expect(await controller.updateReview(bob, id, { rating: 1 })).toEqual({
      error: "Only the review's author or an admin can change it.",
      status: 403,
    });
    expect((await stored())[0]?.rating).toBe(4);
    expect(calls.delta).toEqual([]);
  });

  test('AD-5: an unknown review is a 404 failure before any permission check', async () => {
    expect(await controller.updateReview(bob, '9'.repeat(24), { rating: 1 })).toMatchObject({
      status: 404,
    });
  });

  test('uses the stored previous rating for the delta when the review changed after the read', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    // Another request changes the rating between this request's read and its write.
    aroundUpdate(
      () => Review.updateOne({}, { rating: 2 }),
      async () => undefined,
    );
    await controller.updateReview(alice, id, { rating: 5 });
    expect(calls.delta).toEqual([[MOVIE, 0, 3]]);
  });

  test('does not take the delta from the re-read review, which a later request may have changed', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    aroundUpdate(
      async () => undefined,
      () => Review.updateOne({}, { rating: 1 }),
    );
    await controller.updateReview(alice, id, { rating: 5 });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
  });

  test('a malformed id is a 404 failure for an update and a delete, and never reaches the database', async () => {
    const read = jest.spyOn(Review, 'findById');
    const missing = { error: 'Review not found.', status: 404 };
    expect(await controller.updateReview(alice, 'nope', { rating: 1 })).toEqual(missing);
    expect(await controller.removeReview(alice, 'nope')).toEqual(missing);
    expect(read).not.toHaveBeenCalled();
  });

  test('is a 404 failure when the review vanished before the write matched anything', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    jest.spyOn(Review, 'findByIdAndUpdate').mockResolvedValue(null as never);
    calls.delta.length = 0;
    expect(await controller.updateReview(alice, id, { rating: 1 })).toMatchObject({ status: 404 });
    expect(calls.delta).toEqual([]);
  });

  test('INV-5: a delete between the write and the re-read still applies the delta, then is a 404 failure', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    // A DELETE removes the review right after the update matched it.
    aroundUpdate(
      async () => undefined,
      () => Review.deleteMany({}),
    );
    expect(await controller.updateReview(alice, id, { rating: 5 })).toMatchObject({ status: 404 });
    expect(calls.delta).toEqual([[MOVIE, 0, 1]]);
  });

  test('put sends 200 with the changed document, and 403 for another member', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    const ok = await send(controller.update.bind(controller), {
      params: { id },
      body: { text: 'y' },
      user: alice,
    });
    expect(ok).toMatchObject({ status: 200, body: { text: 'y' } });
    const refused = await send(controller.update.bind(controller), {
      params: { id },
      body: { text: 'z' },
      user: bob,
    });
    expect(refused).toMatchObject({ status: 403, body: { status: 'fail' } });
  });
});

describe('remove', () => {
  test('E03-REQ-09, E03-REQ-13: the author deletes; count -1 and sum minus the rating', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    calls.delta.length = 0;
    expect(await controller.removeReview(alice, id)).toEqual({ value: null });
    expect(await stored()).toHaveLength(0);
    expect(calls.delta).toEqual([[MOVIE, -1, -4]]);
  });

  test("E03-REQ-09: an admin may delete anyone's review", async () => {
    const { id } = await created(alice, MOVIE, 2, 'x');
    await controller.removeReview(admin, id);
    expect(await stored()).toHaveLength(0);
  });

  test('E03-REQ-10: another member is a 403 failure with the delete message', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    expect(await controller.removeReview(bob, id)).toEqual({
      error: "Only the review's author or an admin can delete it.",
      status: 403,
    });
    expect(await stored()).toHaveLength(1);
  });

  test('is a 404 failure for an unknown review, and when it was deleted by a racing request', async () => {
    expect(await controller.removeReview(alice, '9'.repeat(24))).toMatchObject({ status: 404 });
    const { id } = await created(alice, MOVIE, 4, 'x');
    jest.spyOn(Review, 'findByIdAndDelete').mockResolvedValue(null as never);
    calls.delta.length = 0;
    expect(await controller.removeReview(alice, id)).toMatchObject({ status: 404 });
    expect(calls.delta).toEqual([]);
  });

  test('delete sends 204 with no body, and 404 and 403 as failures', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    const refused = await send(controller.del.bind(controller), {
      params: { id },
      user: bob,
    });
    expect(refused.status).toBe(403);
    const ok = await send(controller.del.bind(controller), { params: { id }, user: alice });
    expect(ok).toMatchObject({ status: 204, ended: true, body: undefined });
    const gone = await send(controller.del.bind(controller), { params: { id }, user: alice });
    expect(gone).toMatchObject({ status: 404, body: { status: 'fail' } });
  });
});

describe('list of one user (E03-REQ-16)', () => {
  test("?user= lists only that user's reviews as an array, newest first", async () => {
    const other = 'c'.repeat(24);
    setMovieRatings(fakeRatings([MOVIE, other]).ratings);
    await create(alice, MOVIE, 1, 'first');
    await create(bob, MOVIE, 2, 'not mine');
    await create(alice, other, 3, 'second');
    const sent = await send(controller.getAll.bind(controller), { query: { user: ALICE } });
    expect((sent.body as { text: string }[]).map((r) => r.text)).toEqual(['second', 'first']);
  });

  test('a member without reviews gets an empty array', async () => {
    const sent = await send(controller.getAll.bind(controller), { query: { user: BOB } });
    expect(sent).toMatchObject({ status: 200, body: [] });
  });

  test('?movie= and ?user= together narrow the list to both', async () => {
    await create(alice, MOVIE, 1, 'a');
    await create(bob, MOVIE, 2, 'b');
    const sent = await send(controller.getAll.bind(controller), {
      query: { movie: MOVIE, user: BOB },
    });
    expect((sent.body as { text: string }[]).map((r) => r.text)).toEqual(['b']);
  });

  test('every review handler catches a thrown error and answers 400 with its text (02 A s21)', async () => {
    const { id } = await created(alice, MOVIE, 4, 'x');
    const failure = new Error('database down');
    const sentBy = async (handler: Parameters<typeof send>[0], req: Parameters<typeof send>[1]) =>
      (await send(handler, req)).body;
    jest.spyOn(Review.prototype, 'save').mockRejectedValueOnce(failure);
    expect(
      await sentBy(controller.post.bind(controller), {
        body: { movie: MOVIE, rating: 3, text: 'y' },
        user: bob,
      }),
    ).toEqual({ status: 'fail', message: 'database down' });
    jest.spyOn(Review, 'findByIdAndUpdate').mockRejectedValueOnce(failure);
    expect(
      await sentBy(controller.update.bind(controller), {
        params: { id },
        body: { text: 'z' },
        user: alice,
      }),
    ).toEqual({ status: 'fail', message: 'database down' });
    jest.spyOn(Review, 'findByIdAndDelete').mockRejectedValueOnce(failure);
    expect(await sentBy(controller.del.bind(controller), { params: { id }, user: alice })).toEqual({
      status: 'fail',
      message: 'database down',
    });
    jest.spyOn(getMovieRatings(), 'exists').mockRejectedValueOnce(failure);
    expect(await sentBy(controller.getAll.bind(controller), { query: { movie: MOVIE } })).toEqual({
      status: 'fail',
      message: 'database down',
    });
  });

  test('a database error is answered with 400 and its text (02 A s21)', async () => {
    jest.spyOn(Review, 'find').mockImplementation(() => {
      throw new Error('database down');
    });
    const sent = await send(controller.getAll.bind(controller), { query: {} });
    expect(sent).toMatchObject({
      status: 400,
      body: { status: 'fail', message: 'database down' },
    });
  });
});

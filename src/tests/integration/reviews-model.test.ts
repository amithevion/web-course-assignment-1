import mongoose from 'mongoose';
import { ConflictError, NotFoundError } from '../../common/errors';
import { reviewsController } from '../../controllers/reviews_controller';
import { ReviewModel } from '../../models/review_model';
import { removeAllByMovie, removeAllByUser, totalsByMovie } from '../../services/review_service';
import { createUser, insertMovie, setupTestDb } from '../helpers';

setupTestDb();

const newId = () => new mongoose.Types.ObjectId().toHexString();
const paging = (skip: number, limit: number) => ({
  page: Math.floor(skip / limit) + 1,
  limit,
  skip,
});
const asUser = (id: string) => ({ id, role: 'user' as const });

async function setup() {
  const { user } = await createUser({ name: 'Dana Levi' });
  const movie = await insertMovie();
  return { user, movieId: movie.id as string };
}

describe('review model, controller queries and review service', () => {
  it('creates a review and returns its DTO', async () => {
    const { user, movieId } = await setup();
    const dto = await reviewsController.createReview(asUser(user.id), movieId, {
      rating: 4,
      text: 'Great',
    });
    expect(dto).toMatchObject({
      movieId,
      user: { id: user.id, name: 'Dana Levi' },
      rating: 4,
      text: 'Great',
    });
    expect(dto.id).toMatch(/^[0-9a-f]{24}$/);
    expect(new Date(dto.createdAt)).toBeInstanceOf(Date);
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('INV-4: a second review by the same user on the same movie gives ConflictError', async () => {
    const { user, movieId } = await setup();
    const input = { rating: 4, text: 'a' };
    await reviewsController.createReview(asUser(user.id), movieId, input);
    const error = await reviewsController
      .createReview(asUser(user.id), movieId, { ...input, rating: 1 })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).message).toBe('You have already reviewed this movie.');
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('lets different users review one movie, and one user review different movies', async () => {
    const { user, movieId } = await setup();
    const { user: other } = await createUser();
    const second = await insertMovie();
    await reviewsController.createReview(asUser(user.id), movieId, { rating: 4, text: 'a' });
    await reviewsController.createReview(asUser(other.id), movieId, { rating: 2, text: 'b' });
    await reviewsController.createReview(asUser(user.id), second.id, { rating: 3, text: 'c' });
    expect(await ReviewModel.countDocuments()).toBe(3);
  });

  it('getReview returns the DTO, or NotFoundError for an unknown or malformed id', async () => {
    const { user, movieId } = await setup();
    const created = await reviewsController.createReview(asUser(user.id), movieId, {
      rating: 5,
      text: 'x',
    });
    expect(await reviewsController.getReview(created.id)).toEqual(created);
    await expect(reviewsController.getReview(newId())).rejects.toBeInstanceOf(NotFoundError);
    await expect(reviewsController.getReview('abc')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('listByMovie returns newest first with the total and honours skip and limit', async () => {
    const movie = await insertMovie();
    const authors = await Promise.all([1, 2, 3].map(() => createUser()));
    const base = Date.now();
    for (const [index, { user }] of authors.entries()) {
      await ReviewModel.create({
        movie: movie.id,
        user: user.id,
        rating: index + 1,
        text: `r${index + 1}`,
        createdAt: new Date(base + index * 1000),
      });
    }
    const all = await reviewsController.listByMovie(movie.id, paging(0, 10));
    expect(all.meta.total).toBe(3);
    expect(all.data.map((r) => r.text)).toEqual(['r3', 'r2', 'r1']);
    const second = await reviewsController.listByMovie(movie.id, paging(1, 1));
    expect(second.meta.total).toBe(3);
    expect(second.data.map((r) => r.text)).toEqual(['r2']);
    const past = await reviewsController.listByMovie(movie.id, paging(20, 10));
    expect(past.data).toEqual([]);
    expect(past.meta.total).toBe(3);
  });

  it('listByMovie only returns the given movie', async () => {
    const { user, movieId } = await setup();
    const other = await insertMovie();
    await reviewsController.createReview(asUser(user.id), movieId, { rating: 4, text: 'a' });
    const page = await reviewsController.listByMovie(other.id, paging(0, 10));
    expect(page.data).toEqual([]);
    expect(page.meta.total).toBe(0);
  });

  it('updateReview changes only the given fields and moves updatedAt forward', async () => {
    const { user, movieId } = await setup();
    const created = await reviewsController.createReview(asUser(user.id), movieId, {
      rating: 4,
      text: 'a',
    });
    const rated = await reviewsController.updateReview(asUser(user.id), created.id, { rating: 5 });
    expect(rated).toMatchObject({ rating: 5, text: 'a', user: { id: user.id } });
    const edited = await reviewsController.updateReview(asUser(user.id), created.id, { text: 'b' });
    expect(edited).toMatchObject({ rating: 5, text: 'b' });
    expect(new Date(edited.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.updatedAt).getTime(),
    );
  });

  it('updateReview gives NotFoundError for an unknown id', async () => {
    await expect(
      reviewsController.updateReview(asUser(newId()), newId(), { rating: 2 }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('removeReview deletes the review and a second call gives NotFoundError', async () => {
    const { user, movieId } = await setup();
    const created = await reviewsController.createReview(asUser(user.id), movieId, {
      rating: 2,
      text: 'a',
    });
    await reviewsController.removeReview(asUser(user.id), created.id);
    await expect(
      reviewsController.removeReview(asUser(user.id), created.id),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(await ReviewModel.countDocuments()).toBe(0);
  });

  it('totalsByMovie sums the stored reviews, and is 0/0 with none', async () => {
    const movie = await insertMovie();
    expect(await totalsByMovie(movie.id)).toEqual({ count: 0, sum: 0 });
    for (const rating of [4, 2, 5]) {
      const { user } = await createUser();
      await reviewsController.createReview(asUser(user.id), movie.id, { rating, text: 'x' });
    }
    expect(await totalsByMovie(movie.id)).toEqual({ count: 3, sum: 11 });
  });

  it("listByUser returns only that user's reviews, newest first, with the total", async () => {
    const { user } = await setup();
    const { user: other } = await createUser();
    const movies = await Promise.all([1, 2, 3].map(() => insertMovie()));
    const base = Date.now();
    for (const [index, movie] of movies.entries()) {
      await ReviewModel.create({
        movie: movie.id,
        user: user.id,
        rating: index + 1,
        text: `mine ${index + 1}`,
        createdAt: new Date(base + index * 1000),
      });
    }
    await ReviewModel.create({ movie: movies[0]!.id, user: other.id, rating: 5, text: 'theirs' });
    const all = await reviewsController.listByUser(user.id, paging(0, 10));
    expect(all.meta.total).toBe(3);
    expect(all.data.map((r) => r.text)).toEqual(['mine 3', 'mine 2', 'mine 1']);
    const second = await reviewsController.listByUser(user.id, paging(1, 1));
    expect(second.meta.total).toBe(3);
    expect(second.data.map((r) => r.text)).toEqual(['mine 2']);
    const none = await reviewsController.listByUser(newId(), paging(0, 10));
    expect(none.data).toEqual([]);
    expect(none.meta.total).toBe(0);
  });

  it('removeAllByMovie deletes every review of that movie only and returns the count', async () => {
    const movie = await insertMovie();
    const keep = await insertMovie();
    for (const rating of [1, 3, 5]) {
      const { user } = await createUser();
      await reviewsController.createReview(asUser(user.id), movie.id, { rating, text: 'x' });
    }
    const { user } = await createUser();
    await reviewsController.createReview(asUser(user.id), keep.id, { rating: 2, text: 'y' });
    expect(await removeAllByMovie(movie.id)).toBe(3);
    expect(await ReviewModel.countDocuments({ movie: movie.id })).toBe(0);
    expect(await ReviewModel.countDocuments({ movie: keep.id })).toBe(1);
    expect(await removeAllByMovie(movie.id)).toBe(0);
    expect(await removeAllByMovie('abc')).toBe(0);
  });

  it('removeAllByUser deletes every review of the user, leaves the others, and ignores a malformed id', async () => {
    const { user, movieId } = await setup();
    const second = await insertMovie();
    const { user: other } = await createUser();
    await reviewsController.createReview(asUser(user.id), movieId, { rating: 4, text: 'a' });
    await reviewsController.createReview(asUser(user.id), second.id, { rating: 2, text: 'b' });
    await reviewsController.createReview(asUser(other.id), movieId, { rating: 5, text: 'c' });
    expect(await removeAllByUser(user.id)).toBe(2);
    expect(await ReviewModel.countDocuments({ user: user.id })).toBe(0);
    expect(await removeAllByUser(user.id)).toBe(0);
    expect(await removeAllByUser('abc')).toBe(0);
    expect(await ReviewModel.countDocuments({ user: other.id })).toBe(1);
  });
});

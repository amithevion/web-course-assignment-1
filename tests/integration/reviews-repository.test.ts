import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../src/common/errors/index.js';
import { ReviewModel } from '../../src/modules/reviews/review.model.js';
import { reviewRepository } from '../../src/modules/reviews/review.repository.js';
import { createUser, insertMovie, setupTestDb } from '../helpers/index.js';

setupTestDb();

const newId = () => new mongoose.Types.ObjectId().toHexString();

async function setup() {
  const { user } = await createUser({ name: 'Dana Levi' });
  const movie = await insertMovie();
  return { user, movieId: movie.id as string };
}

describe('reviewRepository', () => {
  it('creates a review and returns the record', async () => {
    const { user, movieId } = await setup();
    const record = await reviewRepository.create({
      movieId,
      userId: user.id,
      rating: 4,
      text: 'Great',
    });
    expect(record).toMatchObject({
      movieId,
      userId: user.id,
      rating: 4,
      text: 'Great',
    });
    expect(record.id).toMatch(/^[0-9a-f]{24}$/);
    expect(record.createdAt).toBeInstanceOf(Date);
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('INV-4: a second review by the same user on the same movie gives ConflictError', async () => {
    const { user, movieId } = await setup();
    const input = { movieId, userId: user.id, rating: 4, text: 'a' };
    await reviewRepository.create(input);
    const error = await reviewRepository.create({ ...input, rating: 1 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).message).toBe('You have already reviewed this movie.');
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('lets different users review one movie, and one user review different movies', async () => {
    const { user, movieId } = await setup();
    const { user: other } = await createUser();
    const second = await insertMovie();
    await reviewRepository.create({ movieId, userId: user.id, rating: 4, text: 'a' });
    await reviewRepository.create({ movieId, userId: other.id, rating: 2, text: 'b' });
    await reviewRepository.create({ movieId: second.id, userId: user.id, rating: 3, text: 'c' });
    expect(await ReviewModel.countDocuments()).toBe(3);
  });

  it('findById returns the record, or null for an unknown or malformed id', async () => {
    const { user, movieId } = await setup();
    const created = await reviewRepository.create({
      movieId,
      userId: user.id,
      rating: 5,
      text: 'x',
    });
    expect(await reviewRepository.findById(created.id)).toEqual(created);
    expect(await reviewRepository.findById(newId())).toBeNull();
    expect(await reviewRepository.findById('abc')).toBeNull();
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
    const all = await reviewRepository.listByMovie(movie.id, { skip: 0, limit: 10 });
    expect(all.total).toBe(3);
    expect(all.items.map((r) => r.text)).toEqual(['r3', 'r2', 'r1']);
    const second = await reviewRepository.listByMovie(movie.id, { skip: 1, limit: 1 });
    expect(second.total).toBe(3);
    expect(second.items.map((r) => r.text)).toEqual(['r2']);
    const past = await reviewRepository.listByMovie(movie.id, { skip: 20, limit: 10 });
    expect(past).toEqual({ items: [], total: 3 });
  });

  it('listByMovie only returns the given movie', async () => {
    const { user, movieId } = await setup();
    const other = await insertMovie();
    await reviewRepository.create({ movieId, userId: user.id, rating: 4, text: 'a' });
    const page = await reviewRepository.listByMovie(other.id, { skip: 0, limit: 10 });
    expect(page).toEqual({ items: [], total: 0 });
  });

  it('update returns the previous and the current record, changing only the given fields', async () => {
    const { user, movieId } = await setup();
    const created = await reviewRepository.create({
      movieId,
      userId: user.id,
      rating: 4,
      text: 'a',
    });
    const result = await reviewRepository.update(created.id, { rating: 5 });
    expect(result?.previous).toMatchObject({ rating: 4, text: 'a' });
    expect(result?.current).toMatchObject({ rating: 5, text: 'a', userId: user.id });
    const textOnly = await reviewRepository.update(created.id, { text: 'b' });
    expect(textOnly?.previous.rating).toBe(5);
    expect(textOnly?.current).toMatchObject({ rating: 5, text: 'b' });
    expect(textOnly!.current!.updatedAt.getTime()).toBeGreaterThanOrEqual(
      created.updatedAt.getTime(),
    );
  });

  it('update returns null for an unknown id', async () => {
    expect(await reviewRepository.update(newId(), { rating: 2 })).toBeNull();
  });

  it('remove returns the deleted record and a second call returns null', async () => {
    const { user, movieId } = await setup();
    const created = await reviewRepository.create({
      movieId,
      userId: user.id,
      rating: 2,
      text: 'a',
    });
    expect(await reviewRepository.remove(created.id)).toEqual(created);
    expect(await reviewRepository.remove(created.id)).toBeNull();
    expect(await ReviewModel.countDocuments()).toBe(0);
  });

  it('totalsByMovie sums the stored reviews, and is 0/0 with none', async () => {
    const movie = await insertMovie();
    expect(await reviewRepository.totalsByMovie(movie.id)).toEqual({ count: 0, sum: 0 });
    for (const rating of [4, 2, 5]) {
      const { user } = await createUser();
      await reviewRepository.create({ movieId: movie.id, userId: user.id, rating, text: 'x' });
    }
    expect(await reviewRepository.totalsByMovie(movie.id)).toEqual({ count: 3, sum: 11 });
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
    const all = await reviewRepository.listByUser(user.id, { skip: 0, limit: 10 });
    expect(all.total).toBe(3);
    expect(all.items.map((r) => r.text)).toEqual(['mine 3', 'mine 2', 'mine 1']);
    const second = await reviewRepository.listByUser(user.id, { skip: 1, limit: 1 });
    expect(second).toMatchObject({ total: 3 });
    expect(second.items.map((r) => r.text)).toEqual(['mine 2']);
    expect(await reviewRepository.listByUser(newId(), { skip: 0, limit: 10 })).toEqual({
      items: [],
      total: 0,
    });
  });

  it('removeAllByMovie deletes every review of that movie only and returns the count', async () => {
    const movie = await insertMovie();
    const keep = await insertMovie();
    for (const rating of [1, 3, 5]) {
      const { user } = await createUser();
      await reviewRepository.create({ movieId: movie.id, userId: user.id, rating, text: 'x' });
    }
    const { user } = await createUser();
    await reviewRepository.create({ movieId: keep.id, userId: user.id, rating: 2, text: 'y' });
    expect(await reviewRepository.removeAllByMovie(movie.id)).toBe(3);
    expect(await ReviewModel.countDocuments({ movie: movie.id })).toBe(0);
    expect(await ReviewModel.countDocuments({ movie: keep.id })).toBe(1);
    expect(await reviewRepository.removeAllByMovie(movie.id)).toBe(0);
    expect(await reviewRepository.removeAllByMovie('abc')).toBe(0);
  });

  it('removeOneByUser deletes and returns one review of the user until none is left', async () => {
    const { user, movieId } = await setup();
    const second = await insertMovie();
    const { user: other } = await createUser();
    await reviewRepository.create({ movieId, userId: user.id, rating: 4, text: 'a' });
    await reviewRepository.create({ movieId: second.id, userId: user.id, rating: 2, text: 'b' });
    await reviewRepository.create({ movieId, userId: other.id, rating: 5, text: 'c' });
    const removed = [
      await reviewRepository.removeOneByUser(user.id),
      await reviewRepository.removeOneByUser(user.id),
    ];
    expect(removed.map((r) => r?.rating).sort()).toEqual([2, 4]);
    expect(removed.every((r) => r?.userId === user.id)).toBe(true);
    expect(await reviewRepository.removeOneByUser(user.id)).toBeNull();
    expect(await reviewRepository.removeOneByUser('abc')).toBeNull();
    expect(await ReviewModel.countDocuments({ user: other.id })).toBe(1);
  });
});

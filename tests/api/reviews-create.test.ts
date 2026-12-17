import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ReviewDtoSchema } from '../../src/contracts/schemas.js';
import { ReviewModel } from '../../src/modules/reviews/review.model.js';
import {
  api,
  bearer,
  createUser,
  insertMovie,
  setupTestDb,
  storedTotals,
} from '../helpers/index.js';

setupTestDb();

const url = (movieId: string) => `/api/v1/movies/${movieId}/reviews`;
const valid = { rating: 4, text: 'Smart, patient and moving.' };

describe('POST /api/v1/movies/{movieId}/reviews', () => {
  it('E03-REQ-01: creates a review and returns 201 with the ReviewDto', async () => {
    const { user, token } = await createUser({ name: 'Dana Levi' });
    const movie = await insertMovie();
    const res = await api().post(url(movie.id)).set(bearer(token)).send(valid);
    expect(res.status).toBe(201);
    expect(() => ReviewDtoSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({
      movieId: movie.id,
      user: { id: user.id, name: 'Dana Levi' },
      rating: 4,
      text: 'Smart, patient and moving.',
    });
    expect(Object.keys(res.body.user)).toEqual(['id', 'name']);
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('E03-REQ-11, E03-REQ-14: two reviews give count 2, sum 6, average 3', async () => {
    const movie = await insertMovie();
    const first = await createUser();
    const second = await createUser();
    await api()
      .post(url(movie.id))
      .set(bearer(first.token))
      .send({ rating: 4, text: 'a' })
      .expect(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    await api()
      .post(url(movie.id))
      .set(bearer(second.token))
      .send({ rating: 2, text: 'b' })
      .expect(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });
  });

  it('ignores user and movie fields sent in the body: the author is the token owner', async () => {
    const { user, token } = await createUser();
    const other = await createUser();
    const movie = await insertMovie();
    const res = await api()
      .post(url(movie.id))
      .set(bearer(token))
      .send({ ...valid, user: other.user.id, movieId: 'x' });
    expect(res.status).toBe(201);
    expect(res.body.user.id).toBe(user.id);
  });

  it('INV-2, E03-REQ-18: 401 without a token or with a bad one, and nothing is written', async () => {
    const movie = await insertMovie();
    const none = await api().post(url(movie.id)).send(valid);
    expect(none.status).toBe(401);
    expect(none.body).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Log in to do this.' } });
    await api().post(url(movie.id)).set(bearer('abc')).send(valid).expect(401);
    expect(await ReviewModel.countDocuments()).toBe(0);
    expect((await storedTotals(movie.id)).count).toBe(0);
  });

  it.each([
    ['rating 0', { rating: 0, text: 'x' }, 'rating', 'Rating must be a whole number from 1 to 5.'],
    ['rating 6', { rating: 6, text: 'x' }, 'rating', 'Rating must be a whole number from 1 to 5.'],
    [
      'rating 3.5',
      { rating: 3.5, text: 'x' },
      'rating',
      'Rating must be a whole number from 1 to 5.',
    ],
    [
      'rating as string',
      { rating: '4', text: 'x' },
      'rating',
      'Rating must be a whole number from 1 to 5.',
    ],
    ['missing rating', { text: 'x' }, 'rating', 'Rating must be a whole number from 1 to 5.'],
    ['empty text', { rating: 3, text: '' }, 'text', 'Text must be 1 to 2000 characters.'],
    ['blank text', { rating: 3, text: '   ' }, 'text', 'Text must be 1 to 2000 characters.'],
    [
      'text of 2001 characters',
      { rating: 3, text: 'x'.repeat(2001) },
      'text',
      'Text must be 1 to 2000 characters.',
    ],
  ])(
    'E03-REQ-02, E03-REQ-03, E03-REQ-18: 400 for %s, before any write',
    async (_name, body, path, message) => {
      const { token } = await createUser();
      const movie = await insertMovie();
      const res = await api().post(url(movie.id)).set(bearer(token)).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBe('Request is invalid.');
      expect(res.body.error.details).toEqual([{ path, message }]);
      expect(await ReviewModel.countDocuments()).toBe(0);
      expect((await storedTotals(movie.id)).count).toBe(0);
    },
  );

  it('INV-9: a malformed movie id is 400 "id must be a valid id."', async () => {
    const { token } = await createUser();
    const res = await api().post(url('abc')).set(bearer(token)).send(valid);
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { path: 'movieId', message: 'id must be a valid id.' },
    ]);
  });

  it('check order: invalid input beats a missing movie', async () => {
    const { token } = await createUser();
    const res = await api()
      .post(url(new mongoose.Types.ObjectId().toHexString()))
      .set(bearer(token))
      .send({ rating: 9, text: 'x' });
    expect(res.status).toBe(400);
  });

  it('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const { token } = await createUser();
    const res = await api()
      .post(url(new mongoose.Types.ObjectId().toHexString()))
      .set(bearer(token))
      .send(valid);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Movie not found.' } });
    expect(await ReviewModel.countDocuments()).toBe(0);
  });

  it('E03-REQ-05, INV-4: a second review by the same member is 409 and the totals stay', async () => {
    const { token } = await createUser();
    const movie = await insertMovie();
    await api().post(url(movie.id)).set(bearer(token)).send(valid).expect(201);
    const res = await api()
      .post(url(movie.id))
      .set(bearer(token))
      .send({ rating: 1, text: 'again' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'CONFLICT', message: 'You have already reviewed this movie.' },
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('INV-4: concurrent reviews by one member produce one review and one count', async () => {
    const { token } = await createUser();
    const movie = await insertMovie();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => api().post(url(movie.id)).set(bearer(token)).send(valid)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  it('the same member can review two different movies', async () => {
    const { token } = await createUser();
    const a = await insertMovie();
    const b = await insertMovie();
    await api().post(url(a.id)).set(bearer(token)).send(valid).expect(201);
    await api().post(url(b.id)).set(bearer(token)).send(valid).expect(201);
  });
});

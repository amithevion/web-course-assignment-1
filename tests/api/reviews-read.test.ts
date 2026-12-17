import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ReviewDtoSchema } from '../../src/contracts/schemas.js';
import { reviewPageSchema } from '../../src/modules/reviews/review.schemas.js';
import { ReviewModel } from '../../src/modules/reviews/review.model.js';
import { api, createUser, insertMovie, setupTestDb } from '../helpers/index.js';

setupTestDb();

const list = (movieId: string, query = '') => `/api/v1/movies/${movieId}/reviews${query}`;
const missingId = () => new mongoose.Types.ObjectId().toHexString();

async function seedReviews(count: number) {
  const movie = await insertMovie();
  const created = [];
  const base = Date.now() - 100_000;
  for (let index = 0; index < count; index += 1) {
    const { user } = await createUser({ name: `Member ${index + 1}` });
    const doc = await ReviewModel.create({
      movie: movie.id,
      user: user.id,
      rating: (index % 5) + 1,
      text: `review ${index + 1}`,
      createdAt: new Date(base + index * 1000),
    });
    created.push({ id: doc.id as string, user });
  }
  return { movie, created };
}

describe('GET /api/v1/movies/{movieId}/reviews', () => {
  it('INV-1, E03-REQ-06: is public and returns a Page of ReviewDto, newest first', async () => {
    const { movie } = await seedReviews(3);
    const res = await api().get(list(movie.id));
    expect(res.status).toBe(200);
    expect(() => reviewPageSchema.parse(res.body)).not.toThrow();
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual([
      'review 3',
      'review 2',
      'review 1',
    ]);
    expect(res.body.data[0].user.name).toBe('Member 3');
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
  });

  it('pages with page and limit, and a page past the end is 200 with empty data', async () => {
    const { movie } = await seedReviews(3);
    const second = await api().get(list(movie.id, '?page=2&limit=2'));
    expect(second.status).toBe(200);
    expect(second.body.data.map((r: { text: string }) => r.text)).toEqual(['review 1']);
    expect(second.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
    const past = await api().get(list(movie.id, '?page=9&limit=2'));
    expect(past.body.data).toEqual([]);
    expect(past.body.meta).toMatchObject({ total: 3, totalPages: 2 });
  });

  it('a movie without reviews gives 200 with an empty page, never 404', async () => {
    const movie = await insertMovie();
    const res = await api().get(list(movie.id));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it('only lists reviews of the requested movie', async () => {
    const { movie } = await seedReviews(2);
    const other = await insertMovie();
    expect((await api().get(list(other.id))).body.meta.total).toBe(0);
    expect((await api().get(list(movie.id))).body.meta.total).toBe(2);
  });

  it.each(['?page=0', '?limit=0', '?limit=101', '?page=abc', '?limit=1.5'])(
    'INV-9: paging %s is 400',
    async (query) => {
      const movie = await insertMovie();
      const res = await api().get(list(movie.id, query));
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  it('INV-9: a malformed movie id is 400', async () => {
    const res = await api().get(list('abc'));
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { path: 'movieId', message: 'id must be a valid id.' },
    ]);
  });

  it('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const res = await api().get(list(missingId()));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Movie not found.' } });
  });
});

describe('GET /api/v1/reviews/{id}', () => {
  it('INV-1, E03-REQ-07: is public and returns 200 with the ReviewDto', async () => {
    const { movie, created } = await seedReviews(2);
    const target = created[1]!;
    const res = await api().get(`/api/v1/reviews/${target.id}`);
    expect(res.status).toBe(200);
    expect(() => ReviewDtoSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({
      id: target.id,
      movieId: movie.id,
      user: { id: target.user.id, name: 'Member 2' },
      rating: 2,
      text: 'review 2',
    });
  });

  it('E03-REQ-07: an unknown id is 404 "Review not found."', async () => {
    const res = await api().get(`/api/v1/reviews/${missingId()}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Review not found.' } });
  });

  it('INV-9: a malformed id is 400', async () => {
    const res = await api().get('/api/v1/reviews/abc');
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: 'id', message: 'id must be a valid id.' }]);
  });
});

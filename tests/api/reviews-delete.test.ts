import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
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

async function review(movieId: string, token: string, rating: number) {
  const res = await api()
    .post(`/api/v1/movies/${movieId}/reviews`)
    .set(bearer(token))
    .send({ rating, text: 'text' })
    .expect(201);
  return res.body.id as string;
}

const remove = (id: string) => api().delete(`/api/v1/reviews/${id}`);

describe('DELETE /api/v1/reviews/{id}', () => {
  it('E03-REQ-09, E03-REQ-13: the author deletes: 204, empty body, totals follow', async () => {
    const movie = await insertMovie();
    const first = await createUser();
    const second = await createUser();
    const firstId = await review(movie.id, first.token, 4);
    const secondId = await review(movie.id, second.token, 2);
    const res = await remove(secondId).set(bearer(second.token));
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    await api().get(`/api/v1/reviews/${secondId}`).expect(404);
    await remove(firstId).set(bearer(first.token)).expect(204);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it("E03-REQ-09: an admin may delete another member's review", async () => {
    const movie = await insertMovie();
    const author = await createUser();
    const admin = await createUser({ role: 'admin' });
    const id = await review(movie.id, author.token, 3);
    await remove(id).set(bearer(admin.token)).expect(204);
    expect(await ReviewModel.countDocuments()).toBe(0);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  it('after a delete the member can review the movie again', async () => {
    const movie = await insertMovie();
    const author = await createUser();
    const id = await review(movie.id, author.token, 3);
    await remove(id).set(bearer(author.token)).expect(204);
    await review(movie.id, author.token, 5);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  it('E03-REQ-10, E03-REQ-18, INV-3: another member gets 403 and the review stays', async () => {
    const movie = await insertMovie();
    const author = await createUser();
    const other = await createUser();
    const id = await review(movie.id, author.token, 4);
    const res = await remove(id).set(bearer(other.token));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: { code: 'FORBIDDEN', message: "Only the review's author or an admin can delete it." },
    });
    expect(await ReviewModel.countDocuments()).toBe(1);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  it('INV-2, E03-REQ-18: 401 without a token or with a bad one', async () => {
    const movie = await insertMovie();
    const author = await createUser();
    const id = await review(movie.id, author.token, 4);
    const none = await remove(id);
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe('UNAUTHORIZED');
    await remove(id).set(bearer('abc')).expect(401);
    expect(await ReviewModel.countDocuments()).toBe(1);
  });

  it('E03-REQ-18, INV-9: a malformed id is 400', async () => {
    const { token } = await createUser();
    const res = await remove('abc').set(bearer(token));
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: 'id', message: 'id must be a valid id.' }]);
  });

  it('AD-5: an unknown review is 404', async () => {
    const { token } = await createUser();
    const res = await remove(new mongoose.Types.ObjectId().toHexString()).set(bearer(token));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Review not found.' } });
  });

  it('concurrent deletes of one review give one 204, the rest 404, and the totals fall once', async () => {
    const movie = await insertMovie();
    const author = await createUser();
    const other = await createUser();
    const id = await review(movie.id, author.token, 4);
    await review(movie.id, other.token, 2);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => remove(id).set(bearer(author.token))),
    );
    expect(results.map((r) => r.status).sort()).toEqual([204, 404, 404, 404]);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 2, average: 2 });
  });
});

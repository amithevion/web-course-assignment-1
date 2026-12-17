import { describe, expect, it } from 'vitest';
import { reviewPageSchema } from '../../src/modules/reviews/review.schemas.js';
import { ReviewModel } from '../../src/modules/reviews/review.model.js';
import { api, bearer, createUser, insertMovie, setupTestDb } from '../helpers/index.js';

setupTestDb();

const URL = '/api/v1/users/me/reviews';

async function seed() {
  const { user, token } = await createUser({ name: 'Dana Levi' });
  const { user: other } = await createUser({ name: 'Omer Other' });
  const [first, second] = [await insertMovie(), await insertMovie()];
  const base = Date.now() - 100_000;
  await ReviewModel.create({
    movie: first.id,
    user: user.id,
    rating: 4,
    text: 'older',
    createdAt: new Date(base),
  });
  await ReviewModel.create({
    movie: second.id,
    user: user.id,
    rating: 2,
    text: 'newer',
    createdAt: new Date(base + 5000),
  });
  await ReviewModel.create({ movie: first.id, user: other.id, rating: 5, text: 'not mine' });
  return { user, token, first, second };
}

describe('GET /api/v1/users/me/reviews', () => {
  it("E03-REQ-16: returns a Page of the caller's reviews on both movies, newest first", async () => {
    const { user, token, first, second } = await seed();
    const res = await api().get(URL).set(bearer(token));
    expect(res.status).toBe(200);
    expect(() => reviewPageSchema.parse(res.body)).not.toThrow();
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual(['newer', 'older']);
    expect(res.body.data.map((r: { movieId: string }) => r.movieId)).toEqual([second.id, first.id]);
    expect(
      res.body.data.every(
        (r: { user: unknown }) =>
          JSON.stringify(r.user) === JSON.stringify({ id: user.id, name: 'Dana Levi' }),
      ),
    ).toBe(true);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
  });

  it('pages with page and limit; a page past the end is 200 with empty data', async () => {
    const { token } = await seed();
    const second = await api().get(`${URL}?page=2&limit=1`).set(bearer(token));
    expect(second.status).toBe(200);
    expect(second.body.data.map((r: { text: string }) => r.text)).toEqual(['older']);
    expect(second.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
    const past = await api().get(`${URL}?page=9`).set(bearer(token));
    expect(past.body.data).toEqual([]);
    expect(past.body.meta.total).toBe(2);
  });

  it('a member without reviews gets 200 and an empty page', async () => {
    const { token } = await createUser();
    const res = await api().get(URL).set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it('an admin sees only their own reviews too', async () => {
    await seed();
    const { token } = await createUser({ role: 'admin' });
    const res = await api().get(URL).set(bearer(token));
    expect(res.body.data).toEqual([]);
  });

  it('INV-2, INV-6: without a token or with a bad one it is 401 in the error shape', async () => {
    for (const headers of [{}, bearer('not-a-token')]) {
      const res = await api().get(URL).set(headers);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('INV-9: limit=500, limit=0, page=0 and non-numbers are 400', async () => {
    const { token } = await createUser();
    for (const query of ['limit=500', 'limit=0', 'page=0', 'page=abc']) {
      const res = await api().get(`${URL}?${query}`).set(bearer(token));
      expect(res.status, query).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('does not clash with GET /users/me', async () => {
    const { token } = await createUser({ name: 'Dana Levi' });
    const res = await api().get('/api/v1/users/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Dana Levi');
  });
});

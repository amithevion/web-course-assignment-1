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

const ITERATIONS = 20;

describe('PATCH racing DELETE on one review (INV-5)', () => {
  it('E03-REQ-12, E03-REQ-13: stored totals equal a recomputation after every race', async () => {
    const author = await createUser({ name: 'Author' });
    for (let i = 0; i < ITERATIONS; i += 1) {
      const movie = await insertMovie();
      const created = await api()
        .post(`/api/v1/movies/${movie.id}/reviews`)
        .set(bearer(author.token))
        .send({ rating: 4, text: 'original' })
        .expect(201);
      const id = (created.body as { id: string }).id;

      const [patched, deleted] = await Promise.all([
        api().patch(`/api/v1/reviews/${id}`).set(bearer(author.token)).send({ rating: 5 }),
        api().delete(`/api/v1/reviews/${id}`).set(bearer(author.token)),
      ]);

      // Either order is fine for the PATCH (200, or 404 when the delete won), never an error.
      expect([200, 404]).toContain(patched.status);
      expect(deleted.status).toBe(204);
      const reviews = await ReviewModel.find({ movie: movie.id }).lean();
      expect(reviews).toHaveLength(0);
      expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
    }
  });
});

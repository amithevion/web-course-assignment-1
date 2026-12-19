import Review from '../../models/review_model';
import { api, jwtHeader, createUser, insertMovie, setupTestDb, storedTotals } from '../helpers';

setupTestDb();

const ITERATIONS = 20;

describe('PUT racing DELETE on one review (INV-5)', () => {
  it('E03-REQ-12, E03-REQ-13: stored totals equal a recomputation after every race', async () => {
    const author = await createUser({ name: 'Author' });
    for (let i = 0; i < ITERATIONS; i += 1) {
      const movie = await insertMovie();
      const created = await api()
        .post('/reviews')
        .set(jwtHeader(author.token))
        .send({ movie: movie.id, rating: 4, text: 'original' })
        .expect(201);
      const id = (created.body as { _id: string })._id;

      const [updated, deleted] = await Promise.all([
        api().put(`/reviews/${id}`).set(jwtHeader(author.token)).send({ rating: 5 }),
        api().delete(`/reviews/${id}`).set(jwtHeader(author.token)),
      ]);

      // Either order is fine for the PUT (200, or 404 when the delete won), never an error.
      expect([200, 404]).toContain(updated.status);
      expect(deleted.status).toBe(204);
      const reviews = await Review.find({ movie: movie.id }).lean();
      expect(reviews).toHaveLength(0);
      expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
    }
  });
});

import mongoose from 'mongoose';
import { ReviewSchema } from '../../contracts/schemas';
import { api, jwtHeader, createUser, insertMovie, setupTestDb, storedTotals } from '../helpers';

setupTestDb();

const missingId = () => new mongoose.Types.ObjectId().toHexString();

async function reviewed(rating = 4) {
  const author = await createUser({ name: 'Author' });
  const movie = await insertMovie();
  const res = await api()
    .post('/reviews')
    .set(jwtHeader(author.token))
    .send({ movie: movie.id, rating, text: 'original' })
    .expect(201);
  return { author, movie, review: res.body as { _id: string; updatedAt: string } };
}

const put = (id: string) => api().put(`/reviews/${id}`);

describe('PUT /reviews/{id}', () => {
  it('E03-REQ-20, E03-REQ-12: the author changes the rating; the sum follows', async () => {
    const { author, movie, review } = await reviewed(4);
    const res = await put(review._id).set(jwtHeader(author.token)).send({ rating: 5 });
    expect(res.status).toBe(200);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ _id: review._id, rating: 5, text: 'original' });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  it('E03-REQ-20: a text-only edit keeps the rating and the totals, and moves updatedAt', async () => {
    const { author, movie, review } = await reviewed(4);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const res = await put(review._id).set(jwtHeader(author.token)).send({ text: '  edited  ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ rating: 4, text: 'edited' });
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(
      new Date(review.updatedAt).getTime(),
    );
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  it("E03-REQ-20: an admin may edit another member's review", async () => {
    const { author, movie, review } = await reviewed(4);
    const admin = await createUser({ role: 'admin' });
    const res = await put(review._id).set(jwtHeader(admin.token)).send({ rating: 1 });
    expect(res.status).toBe(200);
    expect(res.body.user).toBe(author.user._id);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 1, average: 1 });
  });

  it('E03-REQ-21: PATCH is gone; it gets the 404 ErrorResponse and changes nothing', async () => {
    const { author, movie, review } = await reviewed(4);
    const res = await api()
      .patch(`/reviews/${review._id}`)
      .set(jwtHeader(author.token))
      .send({ rating: 1 });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      status: 'fail',
      message: `Route not found: PATCH /reviews/${review._id}.`,
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  it('E03-REQ-10, E03-REQ-18, INV-3: another member gets 403 and nothing changes', async () => {
    const { movie, review } = await reviewed(4);
    const other = await createUser();
    const res = await put(review._id).set(jwtHeader(other.token)).send({ rating: 1 });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      status: 'fail',
      message: "Only the review's author or an admin can change it.",
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    const after = await api().get(`/reviews/${review._id}`);
    expect(after.body.rating).toBe(4);
  });

  it('INV-2, E03-REQ-18: 401 without a token, 403 with a bad one', async () => {
    const { review } = await reviewed();
    const none = await put(review._id).send({ rating: 1 });
    expect(none.status).toBe(401);
    expect(none.text).toBe('Unauthorized');
    await put(review._id).set(jwtHeader('abc')).send({ rating: 1 }).expect(403);
  });

  it.each([
    ['an empty body', {}, 'body', 'Send at least one of rating or text.'],
    ['rating 0', { rating: 0 }, 'rating', 'Rating must be a whole number from 1 to 5.'],
    ['rating 6', { rating: 6 }, 'rating', 'Rating must be a whole number from 1 to 5.'],
    ['rating 2.5', { rating: 2.5 }, 'rating', 'Rating must be a whole number from 1 to 5.'],
    ['blank text', { text: ' ' }, 'text', 'Text must be 1 to 2000 characters.'],
    [
      'text of 2001 characters',
      { text: 'x'.repeat(2001) },
      'text',
      'Text must be 1 to 2000 characters.',
    ],
  ])(
    'E03-REQ-20, E03-REQ-18, INV-9: 400 for %s, before any write',
    async (_name, body, _path, message) => {
      const { author, movie, review } = await reviewed(4);
      const res = await put(review._id).set(jwtHeader(author.token)).send(body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'fail', message });
      expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    },
  );

  it('INV-9: a malformed review id is 400', async () => {
    const { author } = await reviewed();
    const res = await put('abc').set(jwtHeader(author.token)).send({ rating: 3 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  it('AD-5: an unknown review is 404, also for a member who would not be allowed', async () => {
    const { token } = await createUser();
    const res = await put(missingId()).set(jwtHeader(token)).send({ rating: 3 });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Review not found.' });
  });

  it('concurrent rating edits leave the totals equal to the final stored rating', async () => {
    const { author, movie, review } = await reviewed(4);
    await Promise.all(
      [1, 2, 3, 5, 2, 4].map((rating) =>
        put(review._id).set(jwtHeader(author.token)).send({ rating }),
      ),
    );
    const final = await api().get(`/reviews/${review._id}`);
    expect(await storedTotals(movie.id)).toEqual({
      count: 1,
      sum: final.body.rating,
      average: final.body.rating,
    });
  });
});

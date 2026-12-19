import mongoose from 'mongoose';
import { ReviewSchema } from '../../contracts/schemas';
import Review from '../../models/review_model';
import { api, createUser, insertMovie, setupTestDb } from '../helpers';

setupTestDb();

// Rows R4, R5, C12: reviews are listed by `GET /reviews` with the filters `?movie=` and `?user=`
// and answer a plain array, newest first; there is no paging.
const list = (movieId: string, query = '') => `/reviews?movie=${movieId}${query}`;
const missingId = () => new mongoose.Types.ObjectId().toHexString();

async function seedReviews(count: number) {
  const movie = await insertMovie();
  const created = [];
  const base = Date.now() - 100_000;
  for (let index = 0; index < count; index += 1) {
    const { user } = await createUser({ name: `Member ${index + 1}` });
    const doc = await Review.create({
      movie: movie.id,
      user: user._id,
      rating: (index % 5) + 1,
      text: `review ${index + 1}`,
      createdAt: new Date(base + index * 1000),
    });
    created.push({ id: doc.id as string, user });
  }
  return { movie, created };
}

describe('GET /reviews?movie=<movieId>', () => {
  it('INV-1, E03-REQ-06: is public and returns a plain array of reviews, newest first', async () => {
    const { movie, created } = await seedReviews(3);
    const res = await api().get(list(movie.id));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(() => ReviewSchema.array().parse(res.body)).not.toThrow();
    expect(res.body.map((r: { text: string }) => r.text)).toEqual([
      'review 3',
      'review 2',
      'review 1',
    ]);
    expect(res.body[0].user).toBe(created[2]!.user._id);
  });

  it('sends every review and ignores paging parameters (row C12)', async () => {
    const { movie } = await seedReviews(3);
    const res = await api().get(list(movie.id, '&page=2&limit=1'));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);
  });

  it('a movie without reviews gives 200 with an empty array, never 404', async () => {
    const movie = await insertMovie();
    const res = await api().get(list(movie.id));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('only lists reviews of the requested movie', async () => {
    const { movie } = await seedReviews(2);
    const other = await insertMovie();
    expect((await api().get(list(other.id))).body).toHaveLength(0);
    expect((await api().get(list(movie.id))).body).toHaveLength(2);
  });

  it('without a filter lists every review', async () => {
    await seedReviews(2);
    await seedReviews(1);
    const res = await api().get('/reviews');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);
  });

  it('INV-9: a malformed movie id is 400', async () => {
    const res = await api().get('/reviews?movie=abc');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'movie must be a valid id.' });
  });

  it('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const res = await api().get(list(missingId()));
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Movie not found.' });
  });

  it('the old nested path GET /movies/:movieId/reviews is gone (row R4)', async () => {
    const { movie } = await seedReviews(1);
    const res = await api().get(`/movies/${movie.id}/reviews`);
    expect(res.status).toBe(404);
    expect(res.body.status).toBe('fail');
  });
});

describe('GET /reviews/:id', () => {
  it('INV-1, E03-REQ-07: is public and returns 200 with the stored review', async () => {
    const { movie, created } = await seedReviews(2);
    const target = created[1]!;
    const res = await api().get(`/reviews/${target.id}`);
    expect(res.status).toBe(200);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({
      _id: target.id,
      movie: movie.id,
      user: target.user._id,
      rating: 2,
      text: 'review 2',
    });
  });

  it('E03-REQ-07: an unknown id is 404 "Review not found."', async () => {
    const res = await api().get(`/reviews/${missingId()}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Review not found.' });
  });

  it('INV-9: a malformed id is 400', async () => {
    const res = await api().get('/reviews/abc');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });
});

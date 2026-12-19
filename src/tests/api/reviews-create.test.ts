import mongoose from 'mongoose';
import { ReviewSchema } from '../../contracts/schemas';
import Review from '../../models/review_model';
import { api, jwtHeader, createUser, insertMovie, setupTestDb, storedTotals } from '../helpers';

setupTestDb();

const URL = '/reviews';
const valid = { rating: 4, text: 'Smart, patient and moving.' };
// The movie is in the body now (row R4): `POST /reviews` with `{ movie, rating, text }`.
const body = (movie: { id: string }, fields: object = valid) => ({ movie: movie.id, ...fields });

describe('POST /reviews', () => {
  it('E03-REQ-01: creates a review and returns 201 with the stored review document', async () => {
    const { user, token } = await createUser({ name: 'Dana Levi' });
    const movie = await insertMovie();
    const res = await api().post(URL).set(jwtHeader(token)).send(body(movie));
    expect(res.status).toBe(201);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({
      movie: movie.id,
      user: user._id,
      rating: 4,
      text: 'Smart, patient and moving.',
    });
    expect(res.body).toHaveProperty('_id');
    expect(res.body).toHaveProperty('__v');
    expect(await Review.countDocuments()).toBe(1);
  });

  it('E03-REQ-11, E03-REQ-14: two reviews give count 2, sum 6, average 3', async () => {
    const movie = await insertMovie();
    const first = await createUser();
    const second = await createUser();
    await api()
      .post(URL)
      .set(jwtHeader(first.token))
      .send(body(movie, { rating: 4, text: 'a' }))
      .expect(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    await api()
      .post(URL)
      .set(jwtHeader(second.token))
      .send(body(movie, { rating: 2, text: 'b' }))
      .expect(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });
  });

  it('ignores a user field sent in the body: the author is the token owner', async () => {
    const { user, token } = await createUser();
    const other = await createUser();
    const movie = await insertMovie();
    const res = await api()
      .post(URL)
      .set(jwtHeader(token))
      .send({ ...body(movie), user: other.user._id });
    expect(res.status).toBe(201);
    expect(res.body.user).toBe(user._id);
  });

  it('INV-2, E03-REQ-18: 401 without a token, 403 with a bad one, and nothing is written', async () => {
    const movie = await insertMovie();
    const none = await api().post(URL).send(body(movie));
    expect(none.status).toBe(401);
    expect(none.text).toBe('Unauthorized');
    const bad = await api().post(URL).set(jwtHeader('abc')).send(body(movie));
    expect(bad.status).toBe(403);
    expect(bad.text).toBe('jwt malformed');
    expect(await Review.countDocuments()).toBe(0);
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
    async (_name, fields, _path, message) => {
      const { token } = await createUser();
      const movie = await insertMovie();
      const res = await api().post(URL).set(jwtHeader(token)).send(body(movie, fields));
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'fail', message });
      expect(await Review.countDocuments()).toBe(0);
      expect((await storedTotals(movie.id)).count).toBe(0);
    },
  );

  it('INV-9: a malformed or missing movie id is 400 "movie must be a valid id."', async () => {
    const { token } = await createUser();
    for (const movie of ['abc', undefined]) {
      const res = await api()
        .post(URL)
        .set(jwtHeader(token))
        .send({ ...valid, movie });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'fail', message: 'movie must be a valid id.' });
    }
  });

  it('check order: invalid input beats a missing movie', async () => {
    const { token } = await createUser();
    const res = await api()
      .post(URL)
      .set(jwtHeader(token))
      .send({ movie: new mongoose.Types.ObjectId().toHexString(), rating: 9, text: 'x' });
    expect(res.status).toBe(400);
  });

  it('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const { token } = await createUser();
    const res = await api()
      .post(URL)
      .set(jwtHeader(token))
      .send({ movie: new mongoose.Types.ObjectId().toHexString(), ...valid });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Movie not found.' });
    expect(await Review.countDocuments()).toBe(0);
  });

  it('E03-REQ-05, INV-4: a second review by the same member is 400 and the totals stay', async () => {
    const { token } = await createUser();
    const movie = await insertMovie();
    await api().post(URL).set(jwtHeader(token)).send(body(movie)).expect(201);
    const res = await api()
      .post(URL)
      .set(jwtHeader(token))
      .send(body(movie, { rating: 1, text: 'again' }));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ status: 'fail', message: 'You have already reviewed this movie.' });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect(await Review.countDocuments()).toBe(1);
  });

  it('INV-4: concurrent reviews by one member produce one review and one count', async () => {
    const { token } = await createUser();
    const movie = await insertMovie();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => api().post(URL).set(jwtHeader(token)).send(body(movie))),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 400, 400, 400, 400]);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  it('the same member can review two different movies', async () => {
    const { token } = await createUser();
    const a = await insertMovie();
    const b = await insertMovie();
    await api().post(URL).set(jwtHeader(token)).send(body(a)).expect(201);
    await api().post(URL).set(jwtHeader(token)).send(body(b)).expect(201);
  });
});

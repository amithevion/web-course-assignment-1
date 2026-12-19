import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import appPromise from '../app';
import { ReviewSchema } from '../contracts/schemas';
import Movie from '../models/movie_model';
import Review from '../models/review_model';
import User from '../models/user_model';

// Lecture 02 A s46 to s54 and 02 B s20 to s25: the member registers in `beforeAll`, logs in in
// `beforeEach`, and the tests of the first `describe` run in order and share `id` (create, get by
// id, get by movie, update, delete). The other `describe`s check every edge of the review routes;
// a test that needs a member, a movie or a review of its own makes it, so no test depends on a
// clean database between tests.

const userEmail = 'test@test.com';
const userPassword = 'Secret123';
let app: Express;
let accessToken = '';
let userId = '';
let movieId = '';
let id = '';
let counter = 0;

beforeAll(async () => {
  app = await appPromise;
  await Promise.all([User.init(), Review.init(), Movie.init()]);
  await Review.deleteMany();
  await Movie.deleteMany();
  await User.deleteMany();
  const res = await request(app)
    .post('/auth/register')
    .send({ name: 'Test', email: userEmail, password: userPassword });
  userId = res.body._id;
  movieId = (await addMovie()).id;
});

async function loginUser() {
  const response = await request(app)
    .post('/auth/login')
    .send({ email: userEmail, password: userPassword });
  accessToken = response.body.accessToken;
}

beforeEach(async () => {
  await loginUser();
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

/** Inserts a movie through the model (the movie routes are Half B's), with the fields it requires. */
async function addMovie(overrides: Record<string, unknown> = {}) {
  counter += 1;
  return Movie.create({
    title: `Test Movie ${counter}`,
    releaseYear: 2000,
    genres: ['Drama'],
    director: 'Test Director',
    actors: [],
    description: '',
    createdBy: new mongoose.Types.ObjectId(),
    ...overrides,
  });
}

/** Registers a member with a new email through the API, logs in, and returns the user and token. */
async function newMember(role: 'user' | 'admin' = 'user', name = 'Member') {
  counter += 1;
  const email = `member${counter}@example.com`;
  const registered = await request(app)
    .post('/auth/register')
    .send({ name, email, password: userPassword });
  expect(registered.statusCode).toEqual(200);
  if (role === 'admin') await User.updateOne({ _id: registered.body._id }, { role: 'admin' });
  const login = await request(app).post('/auth/login').send({ email, password: userPassword });
  expect(login.statusCode).toEqual(200);
  return { user: registered.body as { _id: string }, token: login.body.accessToken as string };
}

/** The stored rating totals of a movie, read straight from the movies collection. */
async function storedTotals(movie: string) {
  const stored = await Movie.findById(movie).lean();
  return {
    count: stored?.ratingCount,
    sum: stored?.ratingSum,
    average: stored?.averageRating ?? null,
  };
}

const missingId = () => new mongoose.Types.ObjectId().toHexString();
const URL = '/reviews';
const valid = { rating: 4, text: 'Smart, patient and moving.' };
// The movie is in the body (row R4): `POST /reviews` with `{ movie, rating, text }`.
const body = (movie: { id: string }, fields: object = valid) => ({ movie: movie.id, ...fields });

describe('Review test', () => {
  const review = { rating: 4, text: 'Great' };

  test('review create', async () => {
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'JWT ' + accessToken)
      .send({ ...review, movie: movieId });
    expect(res.statusCode).toEqual(201);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toHaveProperty('_id');
    expect(res.body).toHaveProperty('__v');
    id = res.body._id;
    expect(res.body.rating).toEqual(review.rating);
    expect(res.body.text).toEqual(review.text);
    expect(res.body.movie).toEqual(movieId);
    expect(res.body.user).toEqual(userId);
    expect(await Review.countDocuments({ movie: movieId })).toEqual(1);
  });

  test('review get by id', async () => {
    const res = await request(app).get(`${URL}/${id}`);
    expect(res.statusCode).toEqual(200);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body._id).toEqual(id);
    expect(res.body.rating).toEqual(review.rating);
  });

  test('review get by movie', async () => {
    const res = await request(app).get(`${URL}?movie=${movieId}`);
    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]._id).toEqual(id);
    expect(res.body[0].text).toEqual(review.text);
  });

  test('review update', async () => {
    const res = await request(app)
      .put(`${URL}/${id}`)
      .set('Authorization', 'JWT ' + accessToken)
      .send({ rating: 5 });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({ _id: id, rating: 5, text: review.text });
    expect(await storedTotals(movieId)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  test('review delete', async () => {
    const res = await request(app)
      .delete(`${URL}/${id}`)
      .set('Authorization', 'JWT ' + accessToken);
    expect(res.statusCode).toEqual(204);
    expect(res.text).toEqual('');
    expect((await request(app).get(`${URL}/${id}`)).statusCode).toEqual(404);
    expect(await storedTotals(movieId)).toEqual({ count: 0, sum: 0, average: null });
  });
});

describe('POST /reviews', () => {
  test('E03-REQ-01: creates a review and returns 201 with the stored review document', async () => {
    const { user, token } = await newMember('user', 'Dana Levi');
    const movie = await addMovie();
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'JWT ' + token)
      .send(body(movie));
    expect(res.statusCode).toEqual(201);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({
      movie: movie.id,
      user: user._id,
      rating: 4,
      text: 'Smart, patient and moving.',
    });
    expect(res.body).toHaveProperty('_id');
    expect(res.body).toHaveProperty('__v');
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(1);
  });

  test('E03-REQ-11, E03-REQ-14: two reviews give count 2, sum 6, average 3', async () => {
    const movie = await addMovie();
    const first = await newMember();
    const second = await newMember();
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'JWT ' + first.token)
          .send(body(movie, { rating: 4, text: 'a' }))
      ).statusCode,
    ).toEqual(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'JWT ' + second.token)
          .send(body(movie, { rating: 2, text: 'b' }))
      ).statusCode,
    ).toEqual(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 2, sum: 6, average: 3 });
  });

  test('ignores a user field sent in the body: the author is the token owner', async () => {
    const { user, token } = await newMember();
    const other = await newMember();
    const movie = await addMovie();
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'JWT ' + token)
      .send({ ...body(movie), user: other.user._id });
    expect(res.statusCode).toEqual(201);
    expect(res.body.user).toEqual(user._id);
  });

  test('INV-2, E03-REQ-18: 401 without a token, 403 with a bad one, and nothing is written', async () => {
    const movie = await addMovie();
    const none = await request(app).post(URL).send(body(movie));
    expect(none.statusCode).toEqual(401);
    expect(none.text).toEqual('Unauthorized');
    const bad = await request(app).post(URL).set('Authorization', 'JWT abc').send(body(movie));
    expect(bad.statusCode).toEqual(403);
    expect(bad.text).toEqual('jwt malformed');
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(0);
    expect((await storedTotals(movie.id)).count).toEqual(0);
  });

  test.each([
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
      const { token } = await newMember();
      const movie = await addMovie();
      const res = await request(app)
        .post(URL)
        .set('Authorization', 'JWT ' + token)
        .send(body(movie, fields));
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual({ status: 'fail', message });
      expect(await Review.countDocuments({ movie: movie.id })).toEqual(0);
      expect((await storedTotals(movie.id)).count).toEqual(0);
    },
  );

  test('INV-9: a malformed or missing movie id is 400 "movie must be a valid id."', async () => {
    const { token } = await newMember();
    for (const movie of ['abc', undefined]) {
      const res = await request(app)
        .post(URL)
        .set('Authorization', 'JWT ' + token)
        .send({ ...valid, movie });
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual({ status: 'fail', message: 'movie must be a valid id.' });
    }
  });

  test('check order: invalid input beats a missing movie', async () => {
    const { token } = await newMember();
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'JWT ' + token)
      .send({ movie: missingId(), rating: 9, text: 'x' });
    expect(res.statusCode).toEqual(400);
  });

  test('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const { token } = await newMember();
    const before = await Review.countDocuments();
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'JWT ' + token)
      .send({ movie: missingId(), ...valid });
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Movie not found.' });
    expect(await Review.countDocuments()).toEqual(before);
  });

  test('E03-REQ-05, INV-4: a second review by the same member is 400 and the totals stay', async () => {
    const { token } = await newMember();
    const movie = await addMovie();
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'JWT ' + token)
          .send(body(movie))
      ).statusCode,
    ).toEqual(201);
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'JWT ' + token)
      .send(body(movie, { rating: 1, text: 'again' }));
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'You have already reviewed this movie.' });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(1);
  });

  test('INV-4: concurrent reviews by one member produce one review and one count', async () => {
    const { token } = await newMember();
    const movie = await addMovie();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post(URL)
          .set('Authorization', 'JWT ' + token)
          .send(body(movie)),
      ),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 400, 400, 400, 400]);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test('the same member can review two different movies', async () => {
    const { token } = await newMember();
    const a = await addMovie();
    const b = await addMovie();
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'JWT ' + token)
          .send(body(a))
      ).statusCode,
    ).toEqual(201);
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'JWT ' + token)
          .send(body(b))
      ).statusCode,
    ).toEqual(201);
  });
});

// Rows R4, R5, C12: reviews are listed by `GET /reviews` with the filters `?movie=` and `?user=`
// and answer a plain array, newest first; there is no paging.
const list = (movie: string, query = '') => `/reviews?movie=${movie}${query}`;

async function seedReviews(count: number) {
  const movie = await addMovie();
  const created = [];
  const base = Date.now() - 100_000;
  for (let index = 0; index < count; index += 1) {
    const { user } = await newMember('user', `Member ${index + 1}`);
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
  test('INV-1, E03-REQ-06: is public and returns a plain array of reviews, newest first', async () => {
    const { movie, created } = await seedReviews(3);
    const res = await request(app).get(list(movie.id));
    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.body)).toEqual(true);
    expect(() => ReviewSchema.array().parse(res.body)).not.toThrow();
    expect(res.body.map((r: { text: string }) => r.text)).toEqual([
      'review 3',
      'review 2',
      'review 1',
    ]);
    expect(res.body[0].user).toEqual(created[2]!.user._id);
  });

  test('sends every review and ignores paging parameters (row C12)', async () => {
    const { movie } = await seedReviews(3);
    const res = await request(app).get(list(movie.id, '&page=2&limit=1'));
    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveLength(3);
  });

  test('a movie without reviews gives 200 with an empty array, never 404', async () => {
    const movie = await addMovie();
    const res = await request(app).get(list(movie.id));
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual([]);
  });

  test('only lists reviews of the requested movie', async () => {
    const { movie } = await seedReviews(2);
    const other = await addMovie();
    expect((await request(app).get(list(other.id))).body).toHaveLength(0);
    expect((await request(app).get(list(movie.id))).body).toHaveLength(2);
  });

  test('without a filter lists every review', async () => {
    const first = await seedReviews(2);
    const second = await seedReviews(1);
    const res = await request(app).get('/reviews');
    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveLength(await Review.countDocuments());
    const listed = res.body.map((r: { _id: string }) => r._id);
    expect(listed).toEqual(
      expect.arrayContaining([...first.created, ...second.created].map((c) => c.id)),
    );
  });

  test('INV-9: a malformed movie id is 400', async () => {
    const res = await request(app).get('/reviews?movie=abc');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'movie must be a valid id.' });
  });

  test('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const res = await request(app).get(list(missingId()));
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Movie not found.' });
  });

  test('the old nested path GET /movies/:movieId/reviews is gone (row R4)', async () => {
    const { movie } = await seedReviews(1);
    const res = await request(app).get(`/movies/${movie.id}/reviews`);
    expect(res.statusCode).toEqual(404);
    expect(res.body.status).toEqual('fail');
  });
});

describe('GET /reviews/:id', () => {
  test('INV-1, E03-REQ-07: is public and returns 200 with the stored review', async () => {
    const { movie, created } = await seedReviews(2);
    const target = created[1]!;
    const res = await request(app).get(`/reviews/${target.id}`);
    expect(res.statusCode).toEqual(200);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({
      _id: target.id,
      movie: movie.id,
      user: target.user._id,
      rating: 2,
      text: 'review 2',
    });
  });

  test('E03-REQ-07: an unknown id is 404 "Review not found."', async () => {
    const res = await request(app).get(`/reviews/${missingId()}`);
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Review not found.' });
  });

  test('INV-9: a malformed id is 400', async () => {
    const res = await request(app).get('/reviews/abc');
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });
});

// Rows R4, R5, H14: "my reviews" is `GET /reviews?user=<id>` now, a public filter as `?sender=`
// on 01 B s42; `GET /users/me/reviews` is gone.
async function seedUserReviews() {
  const { user, token } = await newMember('user', 'Dana Levi');
  const { user: other } = await newMember('user', 'Omer Other');
  const [first, second] = [await addMovie(), await addMovie()];
  const base = Date.now() - 100_000;
  await Review.create({
    movie: first.id,
    user: user._id,
    rating: 4,
    text: 'older',
    createdAt: new Date(base),
  });
  await Review.create({
    movie: second.id,
    user: user._id,
    rating: 2,
    text: 'newer',
    createdAt: new Date(base + 5000),
  });
  await Review.create({ movie: first.id, user: other._id, rating: 5, text: 'not mine' });
  return { user, token, other, first, second };
}

describe('GET /reviews?user=<userId>', () => {
  test("E03-REQ-16: returns an array of the user's reviews on both movies, newest first", async () => {
    const { user, first, second } = await seedUserReviews();
    const res = await request(app).get(`${URL}?user=${user._id}`);
    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.body)).toEqual(true);
    expect(() => ReviewSchema.array().parse(res.body)).not.toThrow();
    expect(res.body.map((r: { text: string }) => r.text)).toEqual(['newer', 'older']);
    expect(res.body.map((r: { movie: string }) => r.movie)).toEqual([second.id, first.id]);
    expect(res.body.every((r: { user: string }) => r.user === user._id)).toEqual(true);
  });

  test('needs no token: the filter is public', async () => {
    const { user } = await seedUserReviews();
    expect((await request(app).get(`${URL}?user=${user._id}`)).statusCode).toEqual(200);
  });

  test('shows another user only their own reviews', async () => {
    const { other } = await seedUserReviews();
    const res = await request(app).get(`${URL}?user=${other._id}`);
    expect(res.body.map((r: { text: string }) => r.text)).toEqual(['not mine']);
  });

  test('a user without reviews gets 200 and an empty array', async () => {
    const { user } = await newMember();
    const res = await request(app).get(`${URL}?user=${user._id}`);
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual([]);
  });

  test('INV-9: a user that is not an id is 400 in the sendError shape', async () => {
    const res = await request(app).get(`${URL}?user=not-an-id`);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'user must be a valid id.' });
  });

  test('combines with ?movie=', async () => {
    const { user, first } = await seedUserReviews();
    const res = await request(app).get(`${URL}?user=${user._id}&movie=${first.id}`);
    expect(res.body.map((r: { text: string }) => r.text)).toEqual(['older']);
  });

  test('the old path GET /users/me/reviews is gone (row R4)', async () => {
    const { token } = await seedUserReviews();
    const res = await request(app)
      .get('/users/me/reviews')
      .set('Authorization', 'JWT ' + token);
    expect(res.statusCode).toEqual(404);
  });
});

/** A member posts a review through the API and gets the new review back. */
async function reviewed(rating = 4) {
  const author = await newMember('user', 'Author');
  const movie = await addMovie();
  const res = await request(app)
    .post('/reviews')
    .set('Authorization', 'JWT ' + author.token)
    .send({ movie: movie.id, rating, text: 'original' });
  expect(res.statusCode).toEqual(201);
  return { author, movie, review: res.body as { _id: string; updatedAt: string } };
}

const put = (reviewId: string) => request(app).put(`/reviews/${reviewId}`);

describe('PUT /reviews/{id}', () => {
  test('E03-REQ-20, E03-REQ-12: the author changes the rating; the sum follows', async () => {
    const { author, movie, review } = await reviewed(4);
    const res = await put(review._id)
      .set('Authorization', 'JWT ' + author.token)
      .send({ rating: 5 });
    expect(res.statusCode).toEqual(200);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ _id: review._id, rating: 5, text: 'original' });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  test('E03-REQ-20: a text-only edit keeps the rating and the totals, and moves updatedAt', async () => {
    const { author, movie, review } = await reviewed(4);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const res = await put(review._id)
      .set('Authorization', 'JWT ' + author.token)
      .send({ text: '  edited  ' });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({ rating: 4, text: 'edited' });
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(
      new Date(review.updatedAt).getTime(),
    );
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test("E03-REQ-20: an admin may edit another member's review", async () => {
    const { author, movie, review } = await reviewed(4);
    const admin = await newMember('admin');
    const res = await put(review._id)
      .set('Authorization', 'JWT ' + admin.token)
      .send({ rating: 1 });
    expect(res.statusCode).toEqual(200);
    expect(res.body.user).toEqual(author.user._id);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 1, average: 1 });
  });

  test('E03-REQ-21: PATCH is gone; it gets the 404 ErrorResponse and changes nothing', async () => {
    const { author, movie, review } = await reviewed(4);
    const res = await request(app)
      .patch(`/reviews/${review._id}`)
      .set('Authorization', 'JWT ' + author.token)
      .send({ rating: 1 });
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({
      status: 'fail',
      message: `Route not found: PATCH /reviews/${review._id}.`,
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test('E03-REQ-10, E03-REQ-18, INV-3: another member gets 403 and nothing changes', async () => {
    const { movie, review } = await reviewed(4);
    const other = await newMember();
    const res = await put(review._id)
      .set('Authorization', 'JWT ' + other.token)
      .send({ rating: 1 });
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({
      status: 'fail',
      message: "Only the review's author or an admin can change it.",
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    const after = await request(app).get(`/reviews/${review._id}`);
    expect(after.body.rating).toEqual(4);
  });

  test('INV-2, E03-REQ-18: 401 without a token, 403 with a bad one', async () => {
    const { review } = await reviewed();
    const none = await put(review._id).send({ rating: 1 });
    expect(none.statusCode).toEqual(401);
    expect(none.text).toEqual('Unauthorized');
    const bad = await put(review._id).set('Authorization', 'JWT abc').send({ rating: 1 });
    expect(bad.statusCode).toEqual(403);
  });

  test.each([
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
    async (_name, fields, _path, message) => {
      const { author, movie, review } = await reviewed(4);
      const res = await put(review._id)
        .set('Authorization', 'JWT ' + author.token)
        .send(fields);
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual({ status: 'fail', message });
      expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    },
  );

  test('INV-9: a malformed review id is 400', async () => {
    const { author } = await reviewed();
    const res = await put('abc')
      .set('Authorization', 'JWT ' + author.token)
      .send({ rating: 3 });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  test('AD-5: an unknown review is 404, also for a member who would not be allowed', async () => {
    const { token } = await newMember();
    const res = await put(missingId())
      .set('Authorization', 'JWT ' + token)
      .send({ rating: 3 });
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Review not found.' });
  });

  test('concurrent rating edits leave the totals equal to the final stored rating', async () => {
    const { author, movie, review } = await reviewed(4);
    await Promise.all(
      [1, 2, 3, 5, 2, 4].map((rating) =>
        put(review._id)
          .set('Authorization', 'JWT ' + author.token)
          .send({ rating }),
      ),
    );
    const final = await request(app).get(`/reviews/${review._id}`);
    expect(await storedTotals(movie.id)).toEqual({
      count: 1,
      sum: final.body.rating,
      average: final.body.rating,
    });
  });
});

/** A member posts a review of `movie` through the API and returns the new review id. */
async function review(movie: string, token: string, rating: number) {
  const res = await request(app)
    .post('/reviews')
    .set('Authorization', 'JWT ' + token)
    .send({ movie, rating, text: 'text' });
  expect(res.statusCode).toEqual(201);
  return res.body._id as string;
}

const remove = (reviewId: string) => request(app).delete(`/reviews/${reviewId}`);

describe('DELETE /reviews/{id}', () => {
  test('E03-REQ-09, E03-REQ-13: the author deletes: 204, empty body, totals follow', async () => {
    const movie = await addMovie();
    const first = await newMember();
    const second = await newMember();
    const firstId = await review(movie.id, first.token, 4);
    const secondId = await review(movie.id, second.token, 2);
    const res = await remove(secondId).set('Authorization', 'JWT ' + second.token);
    expect(res.statusCode).toEqual(204);
    expect(res.text).toEqual('');
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect((await request(app).get(`/reviews/${secondId}`)).statusCode).toEqual(404);
    expect((await remove(firstId).set('Authorization', 'JWT ' + first.token)).statusCode).toEqual(
      204,
    );
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test("E03-REQ-09: an admin may delete another member's review", async () => {
    const movie = await addMovie();
    const author = await newMember();
    const admin = await newMember('admin');
    const reviewId = await review(movie.id, author.token, 3);
    expect((await remove(reviewId).set('Authorization', 'JWT ' + admin.token)).statusCode).toEqual(
      204,
    );
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(0);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('after a delete the member can review the movie again', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const reviewId = await review(movie.id, author.token, 3);
    expect((await remove(reviewId).set('Authorization', 'JWT ' + author.token)).statusCode).toEqual(
      204,
    );
    await review(movie.id, author.token, 5);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  test('E03-REQ-10, E03-REQ-18, INV-3: another member gets 403 and the review stays', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const other = await newMember();
    const reviewId = await review(movie.id, author.token, 4);
    const res = await remove(reviewId).set('Authorization', 'JWT ' + other.token);
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({
      status: 'fail',
      message: "Only the review's author or an admin can delete it.",
    });
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(1);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test('INV-2, E03-REQ-18: 401 without a token, 403 with a bad one', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const reviewId = await review(movie.id, author.token, 4);
    const none = await remove(reviewId);
    expect(none.statusCode).toEqual(401);
    expect(none.text).toEqual('Unauthorized');
    expect((await remove(reviewId).set('Authorization', 'JWT abc')).statusCode).toEqual(403);
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(1);
  });

  test('E03-REQ-18, INV-9: a malformed id is 400', async () => {
    const { token } = await newMember();
    const res = await remove('abc').set('Authorization', 'JWT ' + token);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  test('AD-5: an unknown review is 404', async () => {
    const { token } = await newMember();
    const res = await remove(missingId()).set('Authorization', 'JWT ' + token);
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Review not found.' });
  });

  test('concurrent deletes of one review give one 204, the rest 404, and the totals fall once', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const other = await newMember();
    const reviewId = await review(movie.id, author.token, 4);
    await review(movie.id, other.token, 2);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => remove(reviewId).set('Authorization', 'JWT ' + author.token)),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([204, 404, 404, 404]);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 2, average: 2 });
  });
});

const ITERATIONS = 20;

describe('PUT racing DELETE on one review (INV-5)', () => {
  test('E03-REQ-12, E03-REQ-13: stored totals equal a recomputation after every race', async () => {
    const author = await newMember('user', 'Author');
    for (let i = 0; i < ITERATIONS; i += 1) {
      const movie = await addMovie();
      const created = await request(app)
        .post('/reviews')
        .set('Authorization', 'JWT ' + author.token)
        .send({ movie: movie.id, rating: 4, text: 'original' });
      expect(created.statusCode).toEqual(201);
      const reviewId = (created.body as { _id: string })._id;

      const [updated, deleted] = await Promise.all([
        put(reviewId)
          .set('Authorization', 'JWT ' + author.token)
          .send({ rating: 5 }),
        remove(reviewId).set('Authorization', 'JWT ' + author.token),
      ]);

      // Either order is fine for the PUT (200, or 404 when the delete won), never an error.
      expect([200, 404]).toContain(updated.statusCode);
      expect(deleted.statusCode).toEqual(204);
      const reviews = await Review.find({ movie: movie.id }).lean();
      expect(reviews).toHaveLength(0);
      expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
    }
  });
});

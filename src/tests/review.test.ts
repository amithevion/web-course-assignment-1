import { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { createAnalyzer } from '../analyzers';
import appPromise from '../app';
import { MovieDetailsSchema, ReviewSchema } from '../contracts/schemas';
import Movie from '../models/movie_model';
import Review from '../models/review_model';
import User from '../models/user_model';
import { onIdle, start, stop } from '../services/analysis_queue';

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

async function newMember(role: 'user' | 'admin' = 'user', name = 'Member') {
  counter += 1;
  const email = `member${counter}@example.com`;
  const registered = await request(app)
    .post('/auth/register')
    .send({ name, email, password: userPassword });
  expect(registered.statusCode).toEqual(201);
  if (role === 'admin') await User.updateOne({ _id: registered.body._id }, { role: 'admin' });
  const login = await request(app).post('/auth/login').send({ email, password: userPassword });
  expect(login.statusCode).toEqual(200);
  return { user: registered.body as { _id: string }, token: login.body.accessToken as string };
}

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
const body = (movie: { id: string }, fields: object = valid) => ({ movie: movie.id, ...fields });

describe('Review test', () => {
  const review = { rating: 4, text: 'Great' };

  test('review create', async () => {
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'Bearer ' + accessToken)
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
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]._id).toEqual(id);
    expect(res.body.data[0].text).toEqual(review.text);
  });

  test('review update', async () => {
    const res = await request(app)
      .patch(`${URL}/${id}`)
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ rating: 5 });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({ _id: id, rating: 5, text: review.text });
    expect(await storedTotals(movieId)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  test('review delete', async () => {
    const res = await request(app)
      .delete(`${URL}/${id}`)
      .set('Authorization', 'Bearer ' + accessToken);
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
      .set('Authorization', 'Bearer ' + token)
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
          .set('Authorization', 'Bearer ' + first.token)
          .send(body(movie, { rating: 4, text: 'a' }))
      ).statusCode,
    ).toEqual(201);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'Bearer ' + second.token)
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
      .set('Authorization', 'Bearer ' + token)
      .send({ ...body(movie), user: other.user._id });
    expect(res.statusCode).toEqual(201);
    expect(res.body.user).toEqual(user._id);
  });

  test('INV-2, E03-REQ-18: 401 without a token or with a bad one, and nothing is written', async () => {
    const movie = await addMovie();
    const none = await request(app).post(URL).send(body(movie));
    expect(none.statusCode).toEqual(401);
    expect(none.body).toEqual({ status: 'fail', message: 'Unauthorized' });
    const bad = await request(app).post(URL).set('Authorization', 'Bearer abc').send(body(movie));
    expect(bad.statusCode).toEqual(401);
    expect(bad.body).toEqual({ status: 'fail', message: 'jwt malformed' });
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
        .set('Authorization', 'Bearer ' + token)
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
        .set('Authorization', 'Bearer ' + token)
        .send({ ...valid, movie });
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual({ status: 'fail', message: 'movie must be a valid id.' });
    }
  });

  test('check order: invalid input beats a missing movie', async () => {
    const { token } = await newMember();
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'Bearer ' + token)
      .send({ movie: missingId(), rating: 9, text: 'x' });
    expect(res.statusCode).toEqual(400);
  });

  test('E03-REQ-04: an unknown movie is 404 "Movie not found."', async () => {
    const { token } = await newMember();
    const before = await Review.countDocuments();
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'Bearer ' + token)
      .send({ movie: missingId(), ...valid });
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Movie not found.' });
    expect(await Review.countDocuments()).toEqual(before);
  });

  test('E03-REQ-05, INV-4: a second review by the same member is 409 and the totals stay', async () => {
    const { token } = await newMember();
    const movie = await addMovie();
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'Bearer ' + token)
          .send(body(movie))
      ).statusCode,
    ).toEqual(201);
    const res = await request(app)
      .post(URL)
      .set('Authorization', 'Bearer ' + token)
      .send(body(movie, { rating: 1, text: 'again' }));
    expect(res.statusCode).toEqual(409);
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
          .set('Authorization', 'Bearer ' + token)
          .send(body(movie)),
      ),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409, 409, 409, 409]);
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
          .set('Authorization', 'Bearer ' + token)
          .send(body(a))
      ).statusCode,
    ).toEqual(201);
    expect(
      (
        await request(app)
          .post(URL)
          .set('Authorization', 'Bearer ' + token)
          .send(body(b))
      ).statusCode,
    ).toEqual(201);
  });
});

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
  test('INV-1, E03-REQ-06: is public and returns a page of reviews, newest first', async () => {
    const { movie, created } = await seedReviews(3);
    const res = await request(app).get(list(movie.id));
    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.body.data)).toEqual(true);
    expect(() => ReviewSchema.array().parse(res.body.data)).not.toThrow();
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual([
      'review 3',
      'review 2',
      'review 1',
    ]);
    expect(res.body.data[0].user).toEqual(created[2]!.user._id);
  });

  test('page and limit split the list, and meta counts every match', async () => {
    const { movie } = await seedReviews(3);
    const res = await request(app).get(list(movie.id, '&page=2&limit=1'));
    expect(res.statusCode).toEqual(200);
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual(['review 2']);
    expect(res.body.meta).toEqual({ page: 2, limit: 1, total: 3, totalPages: 3 });
  });

  test('a movie without reviews gives 200 with an empty array, never 404', async () => {
    const movie = await addMovie();
    const res = await request(app).get(list(movie.id));
    expect(res.statusCode).toEqual(200);
    expect(res.body.data).toEqual([]);
  });

  test('only lists reviews of the requested movie', async () => {
    const { movie } = await seedReviews(2);
    const other = await addMovie();
    expect((await request(app).get(list(other.id))).body.data).toHaveLength(0);
    expect((await request(app).get(list(movie.id))).body.data).toHaveLength(2);
  });

  test('without a filter lists every review', async () => {
    const first = await seedReviews(2);
    const second = await seedReviews(1);
    const res = await request(app).get('/reviews?limit=100');
    expect(res.statusCode).toEqual(200);
    expect(res.body.data).toHaveLength(await Review.countDocuments());
    const listed = res.body.data.map((r: { _id: string }) => r._id);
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
    expect(Array.isArray(res.body.data)).toEqual(true);
    expect(() => ReviewSchema.array().parse(res.body.data)).not.toThrow();
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual(['newer', 'older']);
    expect(res.body.data.map((r: { movie: string }) => r.movie)).toEqual([second.id, first.id]);
    expect(res.body.data.every((r: { user: string }) => r.user === user._id)).toEqual(true);
  });

  test('needs no token: the filter is public', async () => {
    const { user } = await seedUserReviews();
    expect((await request(app).get(`${URL}?user=${user._id}`)).statusCode).toEqual(200);
  });

  test('shows another user only their own reviews', async () => {
    const { other } = await seedUserReviews();
    const res = await request(app).get(`${URL}?user=${other._id}`);
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual(['not mine']);
  });

  test('a user without reviews gets 200 and an empty array', async () => {
    const { user } = await newMember();
    const res = await request(app).get(`${URL}?user=${user._id}`);
    expect(res.statusCode).toEqual(200);
    expect(res.body.data).toEqual([]);
  });

  test('INV-9: a user that is not an id is 400 in the sendError shape', async () => {
    const res = await request(app).get(`${URL}?user=not-an-id`);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'user must be a valid id.' });
  });

  test('combines with ?movie=', async () => {
    const { user, first } = await seedUserReviews();
    const res = await request(app).get(`${URL}?user=${user._id}&movie=${first.id}`);
    expect(res.body.data.map((r: { text: string }) => r.text)).toEqual(['older']);
  });

  test('the old path GET /users/me/reviews is gone (row R4)', async () => {
    const { token } = await seedUserReviews();
    const res = await request(app)
      .get('/users/me/reviews')
      .set('Authorization', 'Bearer ' + token);
    expect(res.statusCode).toEqual(404);
  });
});

async function reviewed(rating = 4) {
  const author = await newMember('user', 'Author');
  const movie = await addMovie();
  const res = await request(app)
    .post('/reviews')
    .set('Authorization', 'Bearer ' + author.token)
    .send({ movie: movie.id, rating, text: 'original' });
  expect(res.statusCode).toEqual(201);
  return { author, movie, review: res.body as { _id: string; updatedAt: string } };
}

const patch = (reviewId: string) => request(app).patch(`/reviews/${reviewId}`);

describe('PATCH /reviews/{id}', () => {
  test('E03-REQ-20, E03-REQ-12: the author changes the rating; the sum follows', async () => {
    const { author, movie, review } = await reviewed(4);
    const res = await patch(review._id)
      .set('Authorization', 'Bearer ' + author.token)
      .send({ rating: 5 });
    expect(res.statusCode).toEqual(200);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ _id: review._id, rating: 5, text: 'original' });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  test('E03-REQ-20: a text-only edit keeps the rating and the totals, and moves updatedAt', async () => {
    const { author, movie, review } = await reviewed(4);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const res = await patch(review._id)
      .set('Authorization', 'Bearer ' + author.token)
      .send({ text: '  edited  ' });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({ rating: 4, text: 'edited' });
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(
      new Date(review.updatedAt).getTime(),
    );
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test("E03-REQ-20: an admin cannot edit another member's review, but can edit their own", async () => {
    const { movie, review } = await reviewed(4);
    const admin = await newMember('admin');
    const res = await patch(review._id)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ rating: 1 });
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({
      status: 'fail',
      message: "Only the review's author can change it.",
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    const own = await request(app)
      .post('/reviews')
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ movie: movie.id, rating: 2, text: 'mine' });
    const edited = await patch(own.body._id)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ rating: 3 });
    expect(edited.statusCode).toEqual(200);
  });

  test('E03-REQ-21: PUT is gone; it gets the 404 ErrorResponse and changes nothing', async () => {
    const { author, movie, review } = await reviewed(4);
    const res = await request(app)
      .put(`/reviews/${review._id}`)
      .set('Authorization', 'Bearer ' + author.token)
      .send({ rating: 1 });
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({
      status: 'fail',
      message: `Route not found: PUT /reviews/${review._id}.`,
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test('E03-REQ-10, E03-REQ-18, INV-3: another member gets 403 and nothing changes', async () => {
    const { movie, review } = await reviewed(4);
    const other = await newMember();
    const res = await patch(review._id)
      .set('Authorization', 'Bearer ' + other.token)
      .send({ rating: 1 });
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({
      status: 'fail',
      message: "Only the review's author can change it.",
    });
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    const after = await request(app).get(`/reviews/${review._id}`);
    expect(after.body.rating).toEqual(4);
  });

  test('INV-2, E03-REQ-18: 401 without a token or with a bad one', async () => {
    const { review } = await reviewed();
    const none = await patch(review._id).send({ rating: 1 });
    expect(none.statusCode).toEqual(401);
    expect(none.body).toEqual({ status: 'fail', message: 'Unauthorized' });
    const bad = await patch(review._id).set('Authorization', 'Bearer abc').send({ rating: 1 });
    expect(bad.statusCode).toEqual(401);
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
      const res = await patch(review._id)
        .set('Authorization', 'Bearer ' + author.token)
        .send(fields);
      expect(res.statusCode).toEqual(400);
      expect(res.body).toEqual({ status: 'fail', message });
      expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    },
  );

  test('INV-9: a malformed review id is 400', async () => {
    const { author } = await reviewed();
    const res = await patch('abc')
      .set('Authorization', 'Bearer ' + author.token)
      .send({ rating: 3 });
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  test('AD-5: an unknown review is 404, also for a member who would not be allowed', async () => {
    const { token } = await newMember();
    const res = await patch(missingId())
      .set('Authorization', 'Bearer ' + token)
      .send({ rating: 3 });
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Review not found.' });
  });

  test('concurrent rating edits leave the totals equal to the final stored rating', async () => {
    const { author, movie, review } = await reviewed(4);
    await Promise.all(
      [1, 2, 3, 5, 2, 4].map((rating) =>
        patch(review._id)
          .set('Authorization', 'Bearer ' + author.token)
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

async function review(movie: string, token: string, rating: number) {
  const res = await request(app)
    .post('/reviews')
    .set('Authorization', 'Bearer ' + token)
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
    const res = await remove(secondId).set('Authorization', 'Bearer ' + second.token);
    expect(res.statusCode).toEqual(204);
    expect(res.text).toEqual('');
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
    expect((await request(app).get(`/reviews/${secondId}`)).statusCode).toEqual(404);
    expect(
      (await remove(firstId).set('Authorization', 'Bearer ' + first.token)).statusCode,
    ).toEqual(204);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test("E03-REQ-09: an admin may delete another member's review", async () => {
    const movie = await addMovie();
    const author = await newMember();
    const admin = await newMember('admin');
    const reviewId = await review(movie.id, author.token, 3);
    expect(
      (await remove(reviewId).set('Authorization', 'Bearer ' + admin.token)).statusCode,
    ).toEqual(204);
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(0);
    expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
  });

  test('after a delete the member can review the movie again', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const reviewId = await review(movie.id, author.token, 3);
    expect(
      (await remove(reviewId).set('Authorization', 'Bearer ' + author.token)).statusCode,
    ).toEqual(204);
    await review(movie.id, author.token, 5);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 5, average: 5 });
  });

  test('E03-REQ-10, E03-REQ-18, INV-3: another member gets 403 and the review stays', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const other = await newMember();
    const reviewId = await review(movie.id, author.token, 4);
    const res = await remove(reviewId).set('Authorization', 'Bearer ' + other.token);
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({
      status: 'fail',
      message: "Only the review's author or an admin can delete it.",
    });
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(1);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 4, average: 4 });
  });

  test('INV-2, E03-REQ-18: 401 without a token or with a bad one', async () => {
    const movie = await addMovie();
    const author = await newMember();
    const reviewId = await review(movie.id, author.token, 4);
    const none = await remove(reviewId);
    expect(none.statusCode).toEqual(401);
    expect(none.body).toEqual({ status: 'fail', message: 'Unauthorized' });
    expect((await remove(reviewId).set('Authorization', 'Bearer abc')).statusCode).toEqual(401);
    expect(await Review.countDocuments({ movie: movie.id })).toEqual(1);
  });

  test('E03-REQ-18, INV-9: a malformed id is 400', async () => {
    const { token } = await newMember();
    const res = await remove('abc').set('Authorization', 'Bearer ' + token);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({ status: 'fail', message: 'id must be a valid id.' });
  });

  test('AD-5: an unknown review is 404', async () => {
    const { token } = await newMember();
    const res = await remove(missingId()).set('Authorization', 'Bearer ' + token);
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
      Array.from({ length: 4 }, () =>
        remove(reviewId).set('Authorization', 'Bearer ' + author.token),
      ),
    );
    expect(results.map((r) => r.statusCode).sort()).toEqual([204, 404, 404, 404]);
    expect(await storedTotals(movie.id)).toEqual({ count: 1, sum: 2, average: 2 });
  });
});

const retry = (reviewId: string, token: string) =>
  request(app)
    .post(`/reviews/${reviewId}/analysis`)
    .set('Authorization', 'Bearer ' + token);
const setAnalysis = (reviewId: string, analysis: object) =>
  Review.updateOne({ _id: reviewId }, { $set: { analysis } });

describe('POST /reviews/{id}/analysis (E06-REQ-09)', () => {
  const failed = { status: 'failed', error: 'unavailable' };

  test('the author runs a failed analysis again: 202 with the review as pending', async () => {
    const { author, review } = await reviewed();
    await setAnalysis(review._id, failed);
    const before = await Review.findById(review._id).lean();
    const res = await retry(review._id, author.token);
    expect(res.statusCode).toEqual(202);
    expect(() => ReviewSchema.parse(res.body)).not.toThrow();
    expect(res.body).toMatchObject({ _id: review._id, analysis: { status: 'pending' } });
    expect(res.body.analysis).toEqual({ status: 'pending' });
    const after = await Review.findById(review._id).lean();
    expect(after).toEqual({ ...before, analysis: { status: 'pending' } });
  });

  test('an admin can too, also while it is pending or when there is none', async () => {
    const { review } = await reviewed();
    const admin = await newMember('admin', 'Admin');
    expect((await retry(review._id, admin.token)).statusCode).toEqual(202);
    await Review.updateOne({ _id: review._id }, { $unset: { analysis: '' } });
    const res = await retry(review._id, admin.token);
    expect(res.statusCode).toEqual(202);
    expect(res.body.analysis).toEqual({ status: 'pending' });
  });

  test('answers 409 when the analysis is done, and leaves it', async () => {
    const { author, review } = await reviewed();
    await setAnalysis(review._id, { status: 'done', sentiment: 'mixed' });
    const res = await retry(review._id, author.token);
    expect(res.statusCode).toEqual(409);
    expect(res.body).toEqual({
      status: 'fail',
      message: 'The analysis of this review is already done.',
    });
    expect((await Review.findById(review._id).lean())?.analysis?.status).toEqual('done');
  });

  test('answers 401 without a token, 403 to another member, 404 and 400 for a wrong id', async () => {
    const { author, review } = await reviewed();
    await setAnalysis(review._id, failed);
    const other = await newMember();
    expect((await request(app).post(`/reviews/${review._id}/analysis`)).statusCode).toEqual(401);
    const forbidden = await retry(review._id, other.token);
    expect(forbidden.statusCode).toEqual(403);
    expect(forbidden.body.message).toBe(
      "Only the review's author or an admin can run its analysis again.",
    );
    expect((await Review.findById(review._id).lean())?.analysis?.status).toEqual('failed');
    expect((await retry(missingId(), author.token)).statusCode).toEqual(404);
    expect((await retry('nope', author.token)).statusCode).toEqual(400);
  });
});

describe('a review from the save to the movie summary', () => {
  afterEach(async () => {
    await stop();
    jest.restoreAllMocks();
  });

  test('a retry wakes the worker at once', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const { author, review } = await reviewed();
    start(createAnalyzer('rules'));
    await onIdle();
    await setAnalysis(review._id, { status: 'failed', error: 'invalid_output' });
    expect((await retry(review._id, author.token)).statusCode).toEqual(202);
    await onIdle();
    expect((await Review.findById(review._id).lean())?.analysis?.status).toEqual('done');
  });

  test('is pending at once, then done, and then counted in the movie', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    start(createAnalyzer('rules'));
    const author = await newMember();
    const movie = await addMovie();
    const text = 'Great acting, but the plot was a mess. What a waste.';
    const saved = await request(app)
      .post('/reviews')
      .set('Authorization', 'Bearer ' + author.token)
      .send({ movie: movie.id, rating: 5, text });
    expect(saved.statusCode).toEqual(201);
    expect(saved.body.analysis).toEqual({ status: 'pending' });
    await onIdle();

    const read = await request(app).get(`/reviews/${saved.body._id}`);
    expect(() => ReviewSchema.parse(read.body)).not.toThrow();
    expect(read.body.analysis).toMatchObject({
      status: 'done',
      aspects: {
        acting: { label: 'positive', quote: 'Great acting' },
        plot: { label: 'negative', quote: 'the plot was a mess' },
      },
      sentiment: 'mixed',
      analyzer: 'rules',
    });

    const details = await request(app).get(`/movies/${movie.id}`);
    expect(() => MovieDetailsSchema.parse(details.body)).not.toThrow();
    expect(details.body.aspectSummary).toMatchObject({
      analyzedReviews: 1,
      totalReviews: 1,
      aspects: { acting: { positive: 1, negative: 0, mixed: 0 }, plot: { negative: 1 } },
    });
  });
});

const ITERATIONS = 20;

describe('PATCH racing DELETE on one review (INV-5)', () => {
  test('E03-REQ-12, E03-REQ-13: stored totals equal a recomputation after every race', async () => {
    const author = await newMember('user', 'Author');
    for (let i = 0; i < ITERATIONS; i += 1) {
      const movie = await addMovie();
      const created = await request(app)
        .post('/reviews')
        .set('Authorization', 'Bearer ' + author.token)
        .send({ movie: movie.id, rating: 4, text: 'original' });
      expect(created.statusCode).toEqual(201);
      const reviewId = (created.body as { _id: string })._id;

      const [updated, deleted] = await Promise.all([
        patch(reviewId)
          .set('Authorization', 'Bearer ' + author.token)
          .send({ rating: 5 }),
        remove(reviewId).set('Authorization', 'Bearer ' + author.token),
      ]);

      expect([200, 404]).toContain(updated.statusCode);
      expect(deleted.statusCode).toEqual(204);
      const reviews = await Review.find({ movie: movie.id }).lean();
      expect(reviews).toHaveLength(0);
      expect(await storedTotals(movie.id)).toEqual({ count: 0, sum: 0, average: null });
    }
  });
});

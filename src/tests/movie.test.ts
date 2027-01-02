import { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import appPromise from '../app';
import { ASPECTS } from '../contracts/analysis';
import { MovieDetailsSchema, MovieSchema, UserSchema } from '../contracts/schemas';
import Movie from '../models/movie_model';
import Review from '../models/review_model';
import User from '../models/user_model';

const userEmail = 'movie-test@test.com';
const userPassword = 'Secret123';
let app: Express;
let accessToken = '';
let id = '';
let counter = 0;

const arrival = {
  title: 'Arrival',
  releaseYear: 2016,
  genres: ['Drama', 'Sci-Fi'],
  director: 'Denis Villeneuve',
  actors: ['Amy Adams', 'Jeremy Renner'],
  description: 'A linguist works to communicate with visitors from another world.',
};

beforeAll(async () => {
  app = await appPromise;
  await Promise.all([User.init(), Review.init(), Movie.init()]);
  await Review.deleteMany();
  await Movie.deleteMany();
  await User.deleteMany();
  await request(app)
    .post('/auth/register')
    .send({ name: 'Test', email: userEmail, password: userPassword });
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

async function newMember(role: 'user' | 'admin' = 'user') {
  counter += 1;
  const email = `member${counter}@movie-test.com`;
  const reg = await request(app)
    .post('/auth/register')
    .send({ name: `Member ${counter}`, email, password: userPassword });
  if (role === 'admin') await User.updateOne({ _id: reg.body._id }, { role });
  const login = await request(app).post('/auth/login').send({ email, password: userPassword });
  return { id: String(reg.body._id), token: String(login.body.accessToken) };
}

async function addMovie(token: string, overrides: Record<string, unknown> = {}) {
  counter += 1;
  const res = await request(app)
    .post('/movies')
    .set('Authorization', 'Bearer ' + token)
    .send({
      title: `Movie ${counter}`,
      releaseYear: 2000,
      genres: ['Drama'],
      director: 'Test Director',
      ...overrides,
    });
  expect(res.statusCode).toEqual(201);
  return String(res.body._id);
}

async function addReview(token: string, movie: string, rating: number) {
  const res = await request(app)
    .post('/reviews')
    .set('Authorization', 'Bearer ' + token)
    .send({ movie, rating, text: 'Review text.' });
  expect(res.statusCode).toEqual(201);
  return String(res.body._id);
}

describe('Movie test', () => {
  test('movie create', async () => {
    const res = await request(app)
      .post('/movies')
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ ...arrival, ratingCount: 99, averageRating: 5, createdBy: 'someone' });
    expect(res.statusCode).toEqual(201);
    expect(MovieSchema.safeParse(res.body).success).toEqual(true);
    expect(res.body).toMatchObject(arrival);
    expect(res.body.ratingCount).toEqual(0);
    expect(res.body.ratingSum).toEqual(0);
    expect(res.body.averageRating).toBeNull();
    const me = await request(app)
      .get('/users/me')
      .set('Authorization', 'Bearer ' + accessToken);
    expect(res.body.createdBy).toEqual(me.body._id);
    id = res.body._id;
  });

  test('movie get by id', async () => {
    const res = await request(app).get('/movies/' + id);
    expect(res.statusCode).toEqual(200);
    expect(res.body._id).toEqual(id);
    expect(res.body.title).toEqual('Arrival');
  });

  test('movie get all', async () => {
    const res = await request(app).get('/movies');
    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.body.data)).toEqual(true);
    expect(res.body.data.map((movie: { _id: string }) => movie._id)).toContain(id);
  });

  test('movie update', async () => {
    const res = await request(app)
      .patch('/movies/' + id)
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ description: 'A new, longer description.' });
    expect(res.statusCode).toEqual(200);
    expect(res.body.description).toEqual('A new, longer description.');
    expect(res.body.title).toEqual('Arrival');
  });

  test('movie review count and average follow the reviews', async () => {
    const other = await newMember();
    await addReview(accessToken, id, 4);
    await addReview(other.token, id, 5);
    const res = await request(app).get('/movies/' + id);
    expect(res.body.ratingCount).toEqual(2);
    expect(res.body.ratingSum).toEqual(9);
    expect(res.body.averageRating).toEqual(4.5);
  });

  test('movie delete removes its reviews', async () => {
    const res = await request(app)
      .delete('/movies/' + id)
      .set('Authorization', 'Bearer ' + accessToken);
    expect(res.statusCode).toEqual(204);
    expect((await request(app).get('/movies/' + id)).statusCode).toEqual(404);
    expect(await Review.countDocuments({ movie: id })).toEqual(0);
  });
});

describe('Movie create errors', () => {
  test('no token is a 401', async () => {
    const res = await request(app).post('/movies').send(arrival);
    expect(res.statusCode).toEqual(401);
  });

  test('a bad token is a 401', async () => {
    const res = await request(app).post('/movies').set('Authorization', 'Bearer bad').send(arrival);
    expect(res.statusCode).toEqual(401);
  });

  test.each([
    [{ ...arrival, title: '' }, 'Title must be 1 to 200 characters.'],
    [{ ...arrival, releaseYear: 1800 }, 'Release year must be a whole number'],
    [{ ...arrival, releaseYear: 2000.5 }, 'Release year must be a whole number'],
    [{ ...arrival, releaseYear: new Date().getFullYear() + 6 }, 'Release year'],
    [{ ...arrival, genres: [] }, 'Genres must hold 1 to 5'],
    [{ ...arrival, genres: ['Opera'] }, 'Genres must hold 1 to 5'],
    [{ ...arrival, director: undefined }, 'Director must be 1 to 100 characters.'],
    [{ ...arrival, actors: [''] }, 'Actors must be a list'],
    [{ ...arrival, description: 'x'.repeat(2001) }, 'Description must be at most 2000'],
  ])('invalid input is a 400 (%#)', async (body, message) => {
    const res = await request(app)
      .post('/movies')
      .set('Authorization', 'Bearer ' + accessToken)
      .send(body);
    expect(res.statusCode).toEqual(400);
    expect(res.body.status).toEqual('fail');
    expect(res.body.message).toContain(message);
  });

  test('a duplicate title (any case) and year is a 409', async () => {
    await addMovie(accessToken, { title: 'Dune', releaseYear: 2021 });
    const res = await request(app)
      .post('/movies')
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ ...arrival, title: 'DUNE', releaseYear: 2021 });
    expect(res.statusCode).toEqual(409);
    expect(res.body).toEqual({
      status: 'fail',
      message: 'A movie with this title and year already exists.',
    });
  });

  test('the same title in another year is fine', async () => {
    await addMovie(accessToken, { title: 'Dune', releaseYear: 1984 });
  });
});

describe('Movie read errors', () => {
  test('an unknown id is a 404', async () => {
    const res = await request(app).get('/movies/' + new mongoose.Types.ObjectId().toHexString());
    expect(res.statusCode).toEqual(404);
    expect(res.body).toEqual({ status: 'fail', message: 'Movie not found.' });
  });

  test('a malformed id is a 400', async () => {
    const res = await request(app).get('/movies/abc');
    expect(res.statusCode).toEqual(400);
    expect(res.body.message).toEqual('id must be a valid id.');
  });
});

describe('the aspect summary of a movie (E06-REQ-10)', () => {
  const none = { positive: 0, negative: 0, mixed: 0 };
  const empty = Object.fromEntries(ASPECTS.map((aspect) => [aspect, none]));
  const summaryOf = async (movie: string) => {
    const res = await request(app).get(`/movies/${movie}`);
    expect(res.statusCode).toEqual(200);
    expect(() => MovieDetailsSchema.parse(res.body)).not.toThrow();
    return res.body.aspectSummary;
  };
  const insert = (movie: string, analysis?: object) =>
    Review.collection.insertOne({
      movie: new mongoose.Types.ObjectId(movie),
      user: new mongoose.Types.ObjectId(),
      rating: 3,
      text: 'Review text.',
      ...(analysis && { analysis }),
    });
  const done = (labels: Record<string, string>) => ({
    status: 'done',
    aspects: Object.fromEntries(
      ASPECTS.map((aspect) => [aspect, { label: labels[aspect] ?? 'not_mentioned', quote: 'q' }]),
    ),
  });

  test('is all zeros for a movie without reviews', async () => {
    const movie = await addMovie(accessToken);
    expect(await summaryOf(movie)).toEqual({
      analyzedReviews: 0,
      totalReviews: 0,
      aspects: empty,
    });
  });

  test('counts the finished analyses of this movie only, and says how many of how many', async () => {
    const movie = await addMovie(accessToken);
    await insert(movie, done({ acting: 'positive', plot: 'mixed' }));
    await insert(movie, done({ acting: 'positive', plot: 'negative', music: 'negative' }));
    await insert(movie, done({ acting: 'negative' }));
    await insert(movie, { status: 'pending' });
    await insert(movie, { status: 'failed', error: 'unavailable' });
    await insert(movie);
    await insert(await addMovie(accessToken), done({ directing: 'positive' }));
    expect(await summaryOf(movie)).toEqual({
      analyzedReviews: 3,
      totalReviews: 6,
      aspects: {
        ...empty,
        acting: { positive: 2, negative: 1, mixed: 0 },
        plot: { positive: 0, negative: 1, mixed: 1 },
        music: { positive: 0, negative: 1, mixed: 0 },
      },
    });
  });

  test('is not in the list, and not stored', async () => {
    const movie = await addMovie(accessToken);
    await summaryOf(movie);
    const list = await request(app).get('/movies');
    for (const one of list.body.data) expect(one).not.toHaveProperty('aspectSummary');
    expect(await Movie.collection.findOne({ aspectSummary: { $exists: true } })).toBeNull();
  });
});

describe('Movie list filters and sort', () => {
  let member = { id: '', token: '' };
  let rated = '';
  let older = '';
  const ids: string[] = [];

  beforeAll(async () => {
    member = await newMember();
    rated = await addMovie(member.token, {
      title: 'The Matrix',
      releaseYear: 1999,
      genres: ['Action', 'Sci-Fi'],
      director: 'Lana Wachowski',
      actors: ['Keanu Reeves', 'Carrie-Anne Moss'],
    });
    older = await addMovie(member.token, {
      title: 'Casablanca',
      releaseYear: 1942,
      genres: ['Drama', 'Romance'],
      director: 'Michael Curtiz',
      actors: ['Humphrey Bogart'],
    });
    const paddington = await addMovie(member.token, {
      title: 'Paddington (2)',
      releaseYear: 2017,
      genres: ['Comedy', 'Family'],
      director: 'Paul King',
    });
    ids.push(rated, older, paddington);
    await addReview(member.token, rated, 5);
    await addReview(member.token, older, 3);
  });

  const titles = (res: request.Response) => {
    expect(res.statusCode).toEqual(200);
    return res.body.data
      .filter((movie: { _id: string }) => ids.includes(movie._id))
      .map((movie: { title: string }) => movie.title);
  };

  test('newest first by default', async () => {
    const res = await request(app).get('/movies');
    expect(titles(res)).toEqual(['Paddington (2)', 'Casablanca', 'The Matrix']);
  });

  test('title matches part of the text in any case, with regex characters taken literally', async () => {
    expect(titles(await request(app).get('/movies?title=matr'))).toEqual(['The Matrix']);
    expect(titles(await request(app).get('/movies?title=(2)'))).toEqual(['Paddington (2)']);
    expect(titles(await request(app).get('/movies?title=.*'))).toEqual([]);
  });

  test('genre, director and actor filter', async () => {
    expect(titles(await request(app).get('/movies?genre=Sci-Fi'))).toEqual(['The Matrix']);
    expect(titles(await request(app).get('/movies?director=curtiz'))).toEqual(['Casablanca']);
    expect(titles(await request(app).get('/movies?actor=keanu'))).toEqual(['The Matrix']);
  });

  test('year, yearFrom and yearTo filter', async () => {
    expect(titles(await request(app).get('/movies?year=1942'))).toEqual(['Casablanca']);
    expect(titles(await request(app).get('/movies?yearFrom=1990&yearTo=2000'))).toEqual([
      'The Matrix',
    ]);
  });

  test('minRating filters by average rating', async () => {
    expect(titles(await request(app).get('/movies?minRating=4'))).toEqual(['The Matrix']);
  });

  test('page and limit split the list, and meta counts every match', async () => {
    const query = '/movies?sort=title&director=Curtiz';
    const all = await request(app).get('/movies?sort=title');
    const total = all.body.meta.total;
    expect(all.body.meta).toEqual({ page: 1, limit: 20, total, totalPages: 1 });
    const second = await request(app).get('/movies?sort=title&page=2&limit=1');
    expect(second.body.data).toEqual([all.body.data[1]]);
    expect(second.body.meta).toEqual({ page: 2, limit: 1, total, totalPages: total });
    const filtered = await request(app).get(query);
    expect(filtered.body.meta.total).toEqual(1);
    const beyond = await request(app).get('/movies?page=99');
    expect(beyond.statusCode).toEqual(200);
    expect(beyond.body.data).toEqual([]);
  });

  test('filters combine', async () => {
    expect(titles(await request(app).get('/movies?genre=Drama&minRating=4'))).toEqual([]);
  });

  test('sort by title, year and rating', async () => {
    expect(titles(await request(app).get('/movies?sort=title'))).toEqual([
      'Casablanca',
      'Paddington (2)',
      'The Matrix',
    ]);
    expect(titles(await request(app).get('/movies?sort=-releaseYear'))).toEqual([
      'Paddington (2)',
      'The Matrix',
      'Casablanca',
    ]);
    expect(titles(await request(app).get('/movies?sort=-rating'))[0]).toEqual('The Matrix');
    expect(titles(await request(app).get('/movies?sort=createdAt'))[0]).toEqual('The Matrix');
  });

  test.each([
    ['sort=popularity', 'sort must be one of'],
    ['genre=Opera', 'genre must be one of'],
    ['minRating=9', 'minRating must be a number from 1 to 5.'],
    ['year=abc', 'year must be a whole number.'],
    ['page=0', 'page must be a whole number of 1 or more.'],
    ['limit=101', 'limit must be a whole number from 1 to 100.'],
  ])('an invalid query (%s) is a 400', async (query, message) => {
    const res = await request(app).get('/movies?' + query);
    expect(res.statusCode).toEqual(400);
    expect(res.body.message).toContain(message);
  });
});

describe('Movie update and delete permissions', () => {
  let owner = { id: '', token: '' };
  let stranger = { id: '', token: '' };
  let admin = { id: '', token: '' };
  let movie = '';

  beforeAll(async () => {
    owner = await newMember();
    stranger = await newMember();
    admin = await newMember('admin');
    movie = await addMovie(owner.token, { title: 'Owned Movie' });
  });

  test('no token is a 401', async () => {
    expect(
      (
        await request(app)
          .patch('/movies/' + movie)
          .send({ title: 'x' })
      ).statusCode,
    ).toEqual(401);
    expect((await request(app).delete('/movies/' + movie)).statusCode).toEqual(401);
  });

  test('another member gets a 403', async () => {
    const patch = await request(app)
      .patch('/movies/' + movie)
      .set('Authorization', 'Bearer ' + stranger.token)
      .send({ title: 'Stolen' });
    expect(patch.statusCode).toEqual(403);
    expect(patch.body.message).toEqual('Only the movie’s creator or an admin can change it.');
    const del = await request(app)
      .delete('/movies/' + movie)
      .set('Authorization', 'Bearer ' + stranger.token);
    expect(del.statusCode).toEqual(403);
  });

  test('an empty or invalid body is a 400', async () => {
    const empty = await request(app)
      .patch('/movies/' + movie)
      .set('Authorization', 'Bearer ' + owner.token)
      .send({});
    expect(empty.statusCode).toEqual(400);
    expect(empty.body.message).toEqual('Send at least one field to change.');
    const bad = await request(app)
      .patch('/movies/' + movie)
      .set('Authorization', 'Bearer ' + owner.token)
      .send({ genres: [] });
    expect(bad.statusCode).toEqual(400);
  });

  test('a rename onto another movie is a 409', async () => {
    await addMovie(owner.token, { title: 'Taken Title', releaseYear: 2001 });
    const res = await request(app)
      .patch('/movies/' + movie)
      .set('Authorization', 'Bearer ' + owner.token)
      .send({ title: 'taken title', releaseYear: 2001 });
    expect(res.statusCode).toEqual(409);
    expect(res.body.message).toEqual('A movie with this title and year already exists.');
  });

  test('an unknown movie is a 404', async () => {
    const unknown = new mongoose.Types.ObjectId().toHexString();
    const patch = await request(app)
      .patch('/movies/' + unknown)
      .set('Authorization', 'Bearer ' + owner.token)
      .send({ title: 'x' });
    expect(patch.statusCode).toEqual(404);
    const del = await request(app)
      .delete('/movies/' + unknown)
      .set('Authorization', 'Bearer ' + owner.token);
    expect(del.statusCode).toEqual(404);
  });

  test('an admin can change and delete any movie', async () => {
    const patch = await request(app)
      .patch('/movies/' + movie)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ genres: ['Horror'] });
    expect(patch.statusCode).toEqual(200);
    expect(patch.body.genres).toEqual(['Horror']);
    const del = await request(app)
      .delete('/movies/' + movie)
      .set('Authorization', 'Bearer ' + admin.token);
    expect(del.statusCode).toEqual(204);
  });
});

describe('Admin user routes', () => {
  let admin = { id: '', token: '' };
  let member = { id: '', token: '' };
  let movie = '';

  beforeAll(async () => {
    admin = await newMember('admin');
    member = await newMember();
    const author = await newMember();
    movie = await addMovie(author.token, { title: 'Reviewed By Many' });
    await addReview(member.token, movie, 1);
    await addReview(author.token, movie, 5);
  });

  test('an admin lists every user without secrets, oldest first', async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', 'Bearer ' + admin.token);
    expect(res.statusCode).toEqual(200);
    expect(Array.isArray(res.body.data)).toEqual(true);
    for (const user of res.body.data) {
      expect(UserSchema.safeParse(user).success).toEqual(true);
      expect(user.password).toBeUndefined();
      expect(user.refresh_tokens).toBeUndefined();
    }
    const ids = res.body.data.map((user: { _id: string }) => user._id);
    expect(ids.indexOf(admin.id)).toBeLessThan(ids.indexOf(member.id));
  });

  test('the user list is paged', async () => {
    const res = await request(app)
      .get('/users?page=2&limit=1')
      .set('Authorization', 'Bearer ' + admin.token);
    expect(res.body.data).toHaveLength(1);
    const total = await User.countDocuments();
    expect(res.body.meta).toEqual({ page: 2, limit: 1, total, totalPages: total });
  });

  test('a member gets a 403 and no token gets a 401', async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', 'Bearer ' + member.token);
    expect(res.statusCode).toEqual(403);
    expect(res.body).toEqual({ status: 'fail', message: 'Only an admin can do this.' });
    expect((await request(app).get('/users')).statusCode).toEqual(401);
    const patch = await request(app)
      .put(`/users/${member.id}/role`)
      .set('Authorization', 'Bearer ' + member.token)
      .send({ role: 'admin' });
    expect(patch.statusCode).toEqual(403);
    const del = await request(app)
      .delete('/users/' + admin.id)
      .set('Authorization', 'Bearer ' + member.token);
    expect(del.statusCode).toEqual(403);
  });

  test('an admin promotes a member, and the new role works at once', async () => {
    const res = await request(app)
      .put(`/users/${member.id}/role`)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ role: 'admin' });
    expect(res.statusCode).toEqual(200);
    expect(res.body.role).toEqual('admin');
    expect(res.body.password).toBeUndefined();
    const list = await request(app)
      .get('/users')
      .set('Authorization', 'Bearer ' + member.token);
    expect(list.statusCode).toEqual(200);
    const back = await request(app)
      .put(`/users/${member.id}/role`)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ role: 'user' });
    expect(back.body.role).toEqual('user');
  });

  test('a bad role or id is a 400 and an unknown user is a 404', async () => {
    const role = await request(app)
      .put(`/users/${member.id}/role`)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ role: 'owner' });
    expect(role.statusCode).toEqual(400);
    expect(role.body.message).toEqual("Role must be 'user' or 'admin'.");
    const badId = await request(app)
      .put('/users/abc/role')
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ role: 'admin' });
    expect(badId.statusCode).toEqual(400);
    const unknown = new mongoose.Types.ObjectId().toHexString();
    const patch = await request(app)
      .put(`/users/${unknown}/role`)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ role: 'admin' });
    expect(patch.statusCode).toEqual(404);
    expect(patch.body).toEqual({ status: 'fail', message: 'User not found.' });
    const del = await request(app)
      .delete('/users/' + unknown)
      .set('Authorization', 'Bearer ' + admin.token);
    expect(del.statusCode).toEqual(404);
  });

  test('an admin cannot delete their own account or remove their own admin role', async () => {
    for (const id of [admin.id, admin.id.toUpperCase()]) {
      const del = await request(app)
        .delete('/users/' + id)
        .set('Authorization', 'Bearer ' + admin.token);
      expect(del.statusCode).toEqual(403);
      expect(del.body).toEqual({
        status: 'fail',
        message: 'An admin cannot delete their own account.',
      });
      const demote = await request(app)
        .put(`/users/${id}/role`)
        .set('Authorization', 'Bearer ' + admin.token)
        .send({ role: 'user' });
      expect(demote.statusCode).toEqual(403);
      expect(demote.body).toEqual({
        status: 'fail',
        message: 'An admin cannot remove their own admin role.',
      });
    }
    const keep = await request(app)
      .put(`/users/${admin.id}/role`)
      .set('Authorization', 'Bearer ' + admin.token)
      .send({ role: 'admin' });
    expect(keep.statusCode).toEqual(200);
    expect(keep.body.role).toEqual('admin');
  });

  test('an admin deletes a user, their reviews go and the ratings follow', async () => {
    const res = await request(app)
      .delete('/users/' + member.id)
      .set('Authorization', 'Bearer ' + admin.token);
    expect(res.statusCode).toEqual(204);
    expect(await User.exists({ _id: member.id })).toBeNull();
    expect(await Review.countDocuments({ user: member.id })).toEqual(0);
    const after = await request(app).get('/movies/' + movie);
    expect(after.body.ratingCount).toEqual(1);
    expect(after.body.ratingSum).toEqual(5);
    expect(after.body.averageRating).toEqual(5);
    const gone = await request(app)
      .get('/users/me')
      .set('Authorization', 'Bearer ' + member.token);
    expect(gone.statusCode).toEqual(401);
  });
});

describe('DELETE /users/me', () => {
  const removeMe = (token: string) =>
    request(app)
      .delete('/users/me')
      .set('Authorization', 'Bearer ' + token);

  test('a member deletes their account: reviews go, ratings follow, added movies stay', async () => {
    const leaver = await newMember();
    const other = await newMember();
    const movie = await addMovie(leaver.token);
    await addReview(leaver.token, movie, 1);
    await addReview(other.token, movie, 5);
    const res = await removeMe(leaver.token);
    expect(res.statusCode).toEqual(204);
    expect(await User.exists({ _id: leaver.id })).toBeNull();
    expect(await Review.countDocuments({ user: leaver.id })).toEqual(0);
    const after = await request(app).get('/movies/' + movie);
    expect(after.statusCode).toEqual(200);
    expect(after.body.createdBy).toEqual(leaver.id);
    expect(after.body.ratingCount).toEqual(1);
    expect(after.body.averageRating).toEqual(5);
    expect(await User.exists({ _id: other.id })).not.toBeNull();
    const again = await removeMe(leaver.token);
    expect(again.statusCode).toEqual(401);
  });

  test('without a token it is a 401', async () => {
    const res = await request(app).delete('/users/me');
    expect(res.statusCode).toEqual(401);
  });

  test('an admin gets a 403 and keeps the account', async () => {
    const admin = await newMember('admin');
    const res = await removeMe(admin.token);
    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('An admin cannot delete their own account.');
    expect(await User.exists({ _id: admin.id })).not.toBeNull();
  });
});

describe('movie input that the database refuses or that repeats', () => {
  test.each(['title', 'director', 'actor'])('a null character in ?%s= is a 400', async (name) => {
    const res = await request(app).get(`/movies?${name}=a%00`);
    expect(res.statusCode).toEqual(400);
    expect(res.body).toEqual({
      status: 'fail',
      message: `${name} must not hold a null character.`,
    });
  });

  test('a repeated genre is a 400; a new movie answers with its Location', async () => {
    const { token } = await newMember();
    const add = (genres: string[]) =>
      request(app)
        .post('/movies')
        .set('Authorization', 'Bearer ' + token)
        .send({ title: 'Genres Once', releaseYear: 2020, genres, director: 'D' });
    const repeated = await add(['Drama', 'Drama']);
    expect(repeated.statusCode).toEqual(400);
    expect(repeated.body).toEqual({ status: 'fail', message: 'Genres must not repeat.' });
    const added = await add(['Drama', 'Comedy']);
    expect(added.statusCode).toEqual(201);
    expect(added.headers.location).toEqual(`/movies/${added.body._id}`);
    expect((await request(app).get(added.headers.location!)).body._id).toEqual(added.body._id);
  });
});

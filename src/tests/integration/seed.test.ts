import mongoose from 'mongoose';
import appPromise from '../../app';
import Movie from '../../models/movie_model';
import Review from '../../models/review_model';
import User from '../../models/user_model';
import { DEMO_MEMBER, SEED_MOVIES, seed } from '../../../scripts/seed_database';

// Half B's seed script against the test database: it creates the admin, the demo member, the
// movies and the reviews, the rating totals match the reviews, and a second run adds nothing.

const env = { ...process.env };

beforeAll(async () => {
  await appPromise;
  await Promise.all([Movie.init(), Review.init(), User.init()]);
  await Promise.all([Movie.deleteMany(), Review.deleteMany(), User.deleteMany()]);
  process.env.ADMIN_EMAIL = 'seed-admin@example.com';
  process.env.ADMIN_PASSWORD = 'Admin1234';
});

afterAll(() => {
  process.env = env;
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

describe('seed', () => {
  test('creates the admin, the member, the movies and the reviews', async () => {
    const summary = await seed();
    expect(summary.moviesCreated).toEqual(SEED_MOVIES.length);
    expect(summary.reviewsCreated).toEqual(6);
    expect((await User.findById(summary.adminId))?.role).toEqual('admin');
    expect((await User.findOne({ email: DEMO_MEMBER.email }))?.role).toEqual('user');
    expect(await Movie.countDocuments()).toEqual(SEED_MOVIES.length);
  });

  test('every movie’s totals match its reviews', async () => {
    for (const movie of await Movie.find()) {
      const reviews = await Review.find({ movie: movie._id });
      const sum = reviews.reduce((total, review) => total + review.rating, 0);
      expect({ title: movie.title, count: movie.ratingCount, sum: movie.ratingSum }).toEqual({
        title: movie.title,
        count: reviews.length,
        sum,
      });
    }
    const arrival = await Movie.findOne({ title: 'Arrival' });
    expect(arrival?.averageRating).toEqual(4.5);
  });

  test('a second run adds nothing and makes the admin an admin again', async () => {
    await User.updateOne({ email: 'seed-admin@example.com' }, { role: 'user' });
    const again = await seed();
    expect(again).toMatchObject({ moviesCreated: 0, reviewsCreated: 0 });
    expect((await User.findById(again.adminId))?.role).toEqual('admin');
    expect(await Review.countDocuments()).toEqual(6);
  });

  test('refuses to run without the admin credentials', async () => {
    delete process.env.ADMIN_PASSWORD;
    await expect(seed()).rejects.toThrow('Set ADMIN_EMAIL and ADMIN_PASSWORD');
  });

  test('says which account it could not create when the admin password is too long', async () => {
    process.env.ADMIN_EMAIL = 'long-admin@example.com';
    process.env.ADMIN_PASSWORD = `Aa1${'x'.repeat(70)}`;
    await expect(seed()).rejects.toThrow('Could not create long-admin@example.com: Password must');
    expect(await User.findOne({ email: 'long-admin@example.com' })).toBeNull();
  });
});

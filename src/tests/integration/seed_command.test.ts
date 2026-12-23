import os from 'node:os';
import mongoose from 'mongoose';
import { main, SEED_MOVIES } from '../../../scripts/seed_database';
import Movie from '../../models/movie_model';
import Review from '../../models/review_model';
import User from '../../models/user_model';

// `npm run seed` from the outside: `main` opens and closes its own connection, so this file does
// not import the app. What `seed` stores is covered by seed.test.ts.

const env = { ...process.env };

beforeEach(async () => {
  await mongoose.connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } });
  await Promise.all([Movie.deleteMany(), Review.deleteMany(), User.deleteMany()]);
  await mongoose.connection.close();
  process.env.ADMIN_EMAIL = 'seed-admin@example.com';
  process.env.ADMIN_PASSWORD = 'Admin1234';
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...env };
});

describe('main', () => {
  test('connects, seeds, prints what it added and closes the connection', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await main();
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).toContain('admin seed-admin@example.com');
    expect(line).toContain(`${SEED_MOVIES.length} new movies, 6 new reviews.`);
    expect(line).not.toContain('Admin1234');
    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.disconnected);
  });

  test('closes the connection when the seed fails, and passes the error on', async () => {
    // Empty, not deleted: `main` reads .env, which only fills in names that are not set.
    process.env.ADMIN_PASSWORD = '';
    await expect(main()).rejects.toThrow('Set ADMIN_EMAIL and ADMIN_PASSWORD');
    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.disconnected);
  });
});

describe('scripts/seed.ts', () => {
  async function runCommand(result: Promise<void>) {
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const mainMock = jest.fn(() => result);
    jest.doMock('../../../scripts/seed_database', () => ({ main: mainMock }));
    await jest.isolateModulesAsync(async () => {
      await import('../../../scripts/seed');
    });
    jest.dontMock('../../../scripts/seed_database');
    await result.catch(() => undefined);
    await new Promise((resolve) => setImmediate(resolve));
    return { exit, error, mainMock };
  }

  test('runs main and leaves the exit code alone when it works', async () => {
    const { exit, mainMock } = await runCommand(Promise.resolve());
    expect(mainMock).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
  });

  test('prints the error and exits with 1 when main fails', async () => {
    const failure = new Error('no database');
    const { exit, error } = await runCommand(Promise.reject(failure));
    expect(error).toHaveBeenCalledWith(failure);
    expect(exit).toHaveBeenCalledWith(1);
  });
});

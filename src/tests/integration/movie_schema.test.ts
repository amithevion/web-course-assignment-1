import mongoose from 'mongoose';
import Movie from '../../models/movie_model';
import * as movieModule from '../../models/movie_model';
import appPromise from '../../app';

beforeAll(async () => {
  await appPromise;
  await Promise.all([Movie.init()]);
  await Promise.all([Movie.deleteMany()]);
});

beforeEach(async () => {
  await Promise.all([Movie.deleteMany()]);
});

afterAll((done) => {
  mongoose.connection.close();
  done();
});

let counter = 0;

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

const movieSchema = Movie.schema;

describe('contract Movie model', () => {
  test('registers the Movie model under the name Movie, once and without a guard', () => {
    expect(mongoose.models.Movie).toBe(Movie);
    expect(Movie.modelName).toBe('Movie');
  });

  test('stores the ERD defaults', async () => {
    const movie = await addMovie({ title: 'Arrival', releaseYear: 2016 });
    const stored = await Movie.findById(movie.id).lean();
    expect(stored).toMatchObject({
      title: 'Arrival',
      releaseYear: 2016,
      ratingCount: 0,
      ratingSum: 0,
      averageRating: null,
    });
    expect(stored?.createdAt).toBeInstanceOf(Date);
  });

  test('rejects an unknown genre, an empty title and an out-of-range year', async () => {
    await expect(addMovie({ genres: ['Nonsense'] })).rejects.toThrow();
    await expect(addMovie({ title: '' })).rejects.toThrow();
    await expect(addMovie({ releaseYear: 1700 })).rejects.toThrow();
    await expect(addMovie({ genres: [] })).rejects.toThrow();
  });

  test('rejects the same title and year case-insensitively with a duplicate key error', async () => {
    await addMovie({ title: 'Heat', releaseYear: 1995 });
    await expect(addMovie({ title: 'HEAT', releaseYear: 1995 })).rejects.toMatchObject({
      code: 11000,
    });
    await expect(addMovie({ title: 'Heat', releaseYear: 2024 })).resolves.toBeDefined();
  });
  test('has the contract fields and indexes (the schema lives in this one file)', () => {
    expect(Object.keys(movieModule)).toContain('default');
    expect(Object.keys(movieModule).filter((name) => /schema/i.test(name))).toEqual([]);
    expect(movieSchema.path('title')).toBeDefined();
    expect(Object.keys(movieSchema.paths)).toEqual(
      expect.arrayContaining([
        'title',
        'releaseYear',
        'genres',
        'director',
        'actors',
        'description',
        'createdBy',
        'ratingCount',
        'ratingSum',
        'averageRating',
        'createdAt',
        'updatedAt',
      ]),
    );
    const indexed = movieSchema.indexes().map(([fields]) => Object.keys(fields).join(','));
    expect(indexed).toEqual(
      expect.arrayContaining([
        'title,releaseYear',
        'genres',
        'releaseYear',
        'averageRating',
        'createdAt',
      ]),
    );
  });

  test('is not meant to be extended after import: a method added later never reaches the model', () => {
    movieSchema.method('addedAfterImport', () => 'nope');
    const movie = new Movie({}) as unknown as Record<string, unknown>;
    expect(movie.addedAfterImport).toBeUndefined();
  });
});

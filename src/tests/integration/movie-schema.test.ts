import mongoose from 'mongoose';
import type MongooseType from 'mongoose';
import type * as MovieSchemaModule from '../../contracts/movie-schema';
import { MovieModel, movieSchema } from '../../contracts/movie-schema';
import { insertMovie, setupTestDb } from '../helpers';

setupTestDb();

describe('contract Movie model', () => {
  it('registers the Movie model once and reuses mongoose.models.Movie', async () => {
    expect(mongoose.models.Movie).toBe(MovieModel);
    // In a fresh module registry, a model that is already registered under "Movie" is reused.
    jest.isolateModules(() => {
      const fresh = jest.requireActual<typeof MongooseType>('mongoose');
      const earlier = fresh.model('Movie', new fresh.Schema({}));
      const again = jest.requireActual<typeof MovieSchemaModule>('../../contracts/movie-schema');
      expect(again.MovieModel).toBe(earlier);
    });
  });

  it('stores the ERD defaults', async () => {
    const movie = await insertMovie({ title: 'Arrival', releaseYear: 2016 });
    const stored = await MovieModel.findById(movie.id).lean();
    expect(stored).toMatchObject({
      title: 'Arrival',
      releaseYear: 2016,
      ratingCount: 0,
      ratingSum: 0,
      averageRating: null,
    });
    expect(stored?.createdAt).toBeInstanceOf(Date);
  });

  it('rejects an unknown genre, an empty title and an out-of-range year', async () => {
    await expect(insertMovie({ genres: ['Nonsense'] })).rejects.toThrow();
    await expect(insertMovie({ title: '' })).rejects.toThrow();
    await expect(insertMovie({ releaseYear: 1700 })).rejects.toThrow();
    await expect(insertMovie({ genres: [] })).rejects.toThrow();
  });

  it('rejects the same title and year case-insensitively with a duplicate key error', async () => {
    await insertMovie({ title: 'Heat', releaseYear: 1995 });
    await expect(insertMovie({ title: 'HEAT', releaseYear: 1995 })).rejects.toMatchObject({
      code: 11000,
    });
    await expect(insertMovie({ title: 'Heat', releaseYear: 2024 })).resolves.toBeDefined();
  });
  it('has the contract fields and indexes (the schema lives in this one file)', () => {
    expect(MovieModel.schema).toBe(movieSchema);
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

  it('is not meant to be extended after import: a method added later never reaches the model', () => {
    // Pair contract 3.6: Half B puts movie behaviour in its repository and mapper; a change to
    // the schema itself goes into src/contracts/movie-schema.ts through a PR both partners approve.
    movieSchema.method('addedAfterImport', () => 'nope');
    const movie = new MovieModel({}) as unknown as Record<string, unknown>;
    expect(movie.addedAfterImport).toBeUndefined();
  });
});

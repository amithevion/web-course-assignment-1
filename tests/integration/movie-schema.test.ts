import mongoose from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { MovieModel } from '../../src/contracts/movie-schema.js';
import { insertMovie, setupTestDb } from '../helpers/index.js';

setupTestDb();

describe('contract Movie model', () => {
  it('registers the Movie model once and reuses mongoose.models.Movie', async () => {
    expect(mongoose.models.Movie).toBe(MovieModel);
    vi.resetModules();
    const again = await import('../../src/contracts/movie-schema.js');
    expect(again.MovieModel).toBe(MovieModel);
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
});

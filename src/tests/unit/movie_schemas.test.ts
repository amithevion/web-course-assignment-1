import {
  createMovieBodySchema,
  listMoviesQuerySchema,
  maxReleaseYear,
  updateMovieBodySchema,
} from '../../schemas/movie_schemas';
import { roleBodySchema } from '../../schemas/admin_schemas';
import { contains, escapeRegex } from '../../services/movie_service';

const movie = { title: ' Arrival ', releaseYear: 2016, genres: ['Drama'], director: 'D. V.' };

describe('createMovieBodySchema', () => {
  test('trims the text and drops fields the client may not set', () => {
    const parsed = createMovieBodySchema.parse({ ...movie, ratingCount: 9, createdBy: 'x' });
    expect(parsed).toEqual({
      title: 'Arrival',
      releaseYear: 2016,
      genres: ['Drama'],
      director: 'D. V.',
    });
  });

  test('accepts the first film year and the last allowed year', () => {
    expect(createMovieBodySchema.safeParse({ ...movie, releaseYear: 1888 }).success).toEqual(true);
    expect(
      createMovieBodySchema.safeParse({ ...movie, releaseYear: maxReleaseYear() }).success,
    ).toEqual(true);
    expect(
      createMovieBodySchema.safeParse({ ...movie, releaseYear: maxReleaseYear() + 1 }).success,
    ).toEqual(false);
  });

  test.each([
    { title: '   ' },
    { title: 'x'.repeat(201) },
    { releaseYear: '2016' },
    { genres: ['Drama', 'Drama', 'Drama', 'Drama', 'Drama', 'Drama'] },
    { genres: 'Drama' },
    { genres: ['Drama', 'Sci-Fi', 'Drama'] },
    { director: '' },
    { actors: Array.from({ length: 51 }, () => 'A') },
    { actors: ['x'.repeat(101)] },
    { description: 5 },
  ])('refuses %j', (change) => {
    expect(createMovieBodySchema.safeParse({ ...movie, ...change }).success).toEqual(false);
  });
});

describe('updateMovieBodySchema', () => {
  test('takes any subset of the fields', () => {
    expect(updateMovieBodySchema.parse({ director: 'New' })).toEqual({ director: 'New' });
  });

  test('refuses an empty body', () => {
    const result = updateMovieBodySchema.safeParse({});
    expect(result.success).toEqual(false);
    expect(result.error?.issues[0].message).toEqual('Send at least one field to change.');
  });
});

describe('listMoviesQuerySchema', () => {
  test('coerces the numbers of a query string', () => {
    expect(listMoviesQuerySchema.parse({ year: '1999', minRating: '3.5' })).toEqual({
      year: 1999,
      minRating: 3.5,
      page: 1,
      limit: 20,
    });
  });

  test('takes no filter at all', () => {
    expect(listMoviesQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
  });

  test.each([{ year: '1999.5' }, { minRating: '0' }, { sort: 'rank' }, { title: ' ' }])(
    'refuses %j',
    (query) => {
      expect(listMoviesQuerySchema.safeParse(query).success).toEqual(false);
    },
  );
});

describe('roleBodySchema', () => {
  test('takes user or admin only', () => {
    expect(roleBodySchema.parse({ role: 'admin' })).toEqual({ role: 'admin' });
    expect(roleBodySchema.safeParse({ role: 'owner' }).success).toEqual(false);
    expect(roleBodySchema.safeParse({}).success).toEqual(false);
  });
});

describe('title search (AD-13)', () => {
  test('escapes every regex character', () => {
    expect(escapeRegex('a.b*(c)?[d]')).toEqual('a\\.b\\*\\(c\\)\\?\\[d\\]');
  });

  test('matches part of the text in any case', () => {
    expect(contains('MATR').test('The Matrix')).toEqual(true);
    expect(contains('.*').test('The Matrix')).toEqual(false);
  });
});

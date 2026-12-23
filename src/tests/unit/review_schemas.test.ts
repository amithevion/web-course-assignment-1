import {
  createReviewBodySchema,
  listReviewsQuerySchema,
  updateReviewBodySchema,
} from '../../schemas/review_schemas';

const movie = '665f1c2e8a3b4c5d6e7f8092';

const paths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('createReviewBodySchema', () => {
  test('accepts a whole rating from 1 to 5 and trims the text', () => {
    for (const rating of [1, 2, 3, 4, 5]) {
      const parsed = createReviewBodySchema.parse({ movie, rating, text: '  Fine.  ' });
      expect(parsed).toEqual({ movie, rating, text: 'Fine.' });
    }
  });

  test.each([0, 6, 3.5, -1, '4', null, undefined, Number.NaN])(
    'E03-REQ-02: rejects rating %j with the rating message',
    (rating) => {
      const result = createReviewBodySchema.safeParse({ movie, rating, text: 'ok' });
      expect(result.success).toBe(false);
      expect(paths(result)).toEqual(['rating']);
      expect(result.error?.issues[0]?.message).toBe('Rating must be a whole number from 1 to 5.');
    },
  );

  test.each(['', '   ', 'x'.repeat(2001), undefined, 7])('E03-REQ-03: rejects text %j', (text) => {
    const result = createReviewBodySchema.safeParse({ movie, rating: 3, text });
    expect(result.success).toBe(false);
    expect(paths(result)).toEqual(['text']);
    expect(result.error?.issues[0]?.message).toBe('Text must be 1 to 2000 characters.');
  });

  test('accepts text of exactly 2000 characters', () => {
    expect(
      createReviewBodySchema.safeParse({ movie, rating: 3, text: 'x'.repeat(2000) }).success,
    ).toBe(true);
  });

  test('requires the movie id (it is in the body now, 01 B s41)', () => {
    const missing = createReviewBodySchema.safeParse({ rating: 3, text: 'ok' });
    expect(missing.success).toBe(false);
    expect(paths(missing)).toEqual(['movie']);
    const bad = createReviewBodySchema.safeParse({ movie: 'abc', rating: 3, text: 'ok' });
    expect(bad.error?.issues[0]?.message).toBe('movie must be a valid id.');
  });

  test('ignores unknown keys such as user: the author comes from the token', () => {
    const parsed = createReviewBodySchema.parse({ movie, rating: 3, text: 'ok', user: 'x' });
    expect(parsed).toEqual({ movie, rating: 3, text: 'ok' });
  });
});

describe('updateReviewBodySchema', () => {
  test('accepts either field alone or both', () => {
    expect(updateReviewBodySchema.parse({ rating: 5 })).toEqual({ rating: 5 });
    expect(updateReviewBodySchema.parse({ text: ' new ' })).toEqual({ text: 'new' });
    expect(updateReviewBodySchema.parse({ rating: 1, text: 'a' })).toEqual({
      rating: 1,
      text: 'a',
    });
  });

  test('rejects an empty body', () => {
    const result = updateReviewBodySchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Send at least one of rating or text.');
  });

  test('applies the create rules to the fields that are present', () => {
    expect(updateReviewBodySchema.safeParse({ rating: 6 }).success).toBe(false);
    expect(updateReviewBodySchema.safeParse({ text: '  ' }).success).toBe(false);
  });
});

describe('listReviewsQuerySchema', () => {
  const paging = { page: 1, limit: 20 };

  test('accepts no filter, either filter, or both', () => {
    expect(listReviewsQuerySchema.parse({})).toEqual(paging);
    expect(listReviewsQuerySchema.parse({ movie })).toEqual({ movie, ...paging });
    expect(listReviewsQuerySchema.parse({ user: movie })).toEqual({ user: movie, ...paging });
    expect(listReviewsQuerySchema.parse({ movie, user: movie })).toEqual({
      movie,
      user: movie,
      ...paging,
    });
  });

  test('requires 24-hex ids and names the field', () => {
    const bad = listReviewsQuerySchema.safeParse({ movie: 'abc' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe('movie must be a valid id.');
    expect(listReviewsQuerySchema.safeParse({ user: 'abc' }).error?.issues[0]?.message).toBe(
      'user must be a valid id.',
    );
  });
});

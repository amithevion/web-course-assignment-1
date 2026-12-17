import { describe, expect, it } from 'vitest';
import {
  createReviewBodySchema,
  movieReviewsParamsSchema,
  reviewPageSchema,
  updateReviewBodySchema,
} from '../../src/modules/reviews/review.schemas.js';

const paths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('createReviewBodySchema', () => {
  it('accepts a whole rating from 1 to 5 and trims the text', () => {
    for (const rating of [1, 2, 3, 4, 5]) {
      const parsed = createReviewBodySchema.parse({ rating, text: '  Fine.  ' });
      expect(parsed).toEqual({ rating, text: 'Fine.' });
    }
  });

  it.each([0, 6, 3.5, -1, '4', null, undefined, Number.NaN])(
    'E03-REQ-02: rejects rating %j with the rating message',
    (rating) => {
      const result = createReviewBodySchema.safeParse({ rating, text: 'ok' });
      expect(result.success).toBe(false);
      expect(paths(result)).toEqual(['rating']);
      expect(result.error?.issues[0]?.message).toBe('Rating must be a whole number from 1 to 5.');
    },
  );

  it.each(['', '   ', 'x'.repeat(2001), undefined, 7])('E03-REQ-03: rejects text %j', (text) => {
    const result = createReviewBodySchema.safeParse({ rating: 3, text });
    expect(result.success).toBe(false);
    expect(paths(result)).toEqual(['text']);
    expect(result.error?.issues[0]?.message).toBe('Text must be 1 to 2000 characters.');
  });

  it('accepts text of exactly 2000 characters', () => {
    expect(createReviewBodySchema.safeParse({ rating: 3, text: 'x'.repeat(2000) }).success).toBe(
      true,
    );
  });

  it('ignores unknown keys such as user or movie', () => {
    const parsed = createReviewBodySchema.parse({ rating: 3, text: 'ok', user: 'x', movie: 'y' });
    expect(parsed).toEqual({ rating: 3, text: 'ok' });
  });
});

describe('updateReviewBodySchema', () => {
  it('accepts either field alone or both', () => {
    expect(updateReviewBodySchema.parse({ rating: 5 })).toEqual({ rating: 5 });
    expect(updateReviewBodySchema.parse({ text: ' new ' })).toEqual({ text: 'new' });
    expect(updateReviewBodySchema.parse({ rating: 1, text: 'a' })).toEqual({
      rating: 1,
      text: 'a',
    });
  });

  it('rejects an empty body', () => {
    const result = updateReviewBodySchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Send at least one of rating or text.');
  });

  it('applies the create rules to the fields that are present', () => {
    expect(updateReviewBodySchema.safeParse({ rating: 6 }).success).toBe(false);
    expect(updateReviewBodySchema.safeParse({ text: '  ' }).success).toBe(false);
  });
});

describe('movieReviewsParamsSchema', () => {
  it('requires a 24-hex movieId', () => {
    expect(
      movieReviewsParamsSchema.safeParse({ movieId: '665f1c2e8a3b4c5d6e7f8091' }).success,
    ).toBe(true);
    const bad = movieReviewsParamsSchema.safeParse({ movieId: 'abc' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe('id must be a valid id.');
  });
});

describe('reviewPageSchema', () => {
  it('has the list envelope shape', () => {
    expect(
      reviewPageSchema.safeParse({
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      }).success,
    ).toBe(true);
  });
});

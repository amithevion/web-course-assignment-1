import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/common/errors/index.js';
import { parsePaging, toPage } from '../../src/common/http/paging.js';

describe('parsePaging', () => {
  it('defaults to page 1 and limit 20', () => {
    expect(parsePaging({})).toEqual({ page: 1, limit: 20, skip: 0 });
  });

  it('accepts string values from the query string and computes skip', () => {
    expect(parsePaging({ page: '3', limit: '10' })).toEqual({ page: 3, limit: 10, skip: 20 });
  });

  it('accepts the limits 1 and 100', () => {
    expect(parsePaging({ limit: '1' }).limit).toBe(1);
    expect(parsePaging({ limit: '100' }).limit).toBe(100);
  });

  it.each([
    [{ limit: '0' }, 'limit'],
    [{ limit: '101' }, 'limit'],
    [{ limit: 'x' }, 'limit'],
    [{ limit: '2.5' }, 'limit'],
    [{ page: '0' }, 'page'],
    [{ page: '-1' }, 'page'],
    [{ page: 'x' }, 'page'],
  ])('rejects %o with a 400 naming %s', (query, path) => {
    try {
      parsePaging(query);
      expect.unreachable('parsePaging should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      const validation = error as ValidationError;
      expect(validation.status).toBe(400);
      expect(validation.details?.[0]?.path).toBe(path);
    }
  });
});

describe('toPage', () => {
  it('builds the envelope with totalPages', () => {
    expect(toPage(['a', 'b'], 45, 2, 20)).toEqual({
      data: ['a', 'b'],
      meta: { page: 2, limit: 20, total: 45, totalPages: 3 },
    });
  });

  it('reports 0 totalPages for an empty list', () => {
    expect(toPage([], 0, 1, 20).meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it('keeps the real total on a page past the end', () => {
    expect(toPage([], 5, 9, 20)).toEqual({
      data: [],
      meta: { page: 9, limit: 20, total: 5, totalPages: 1 },
    });
  });
});

import { describe, expect, it } from 'vitest';
import { ReviewDtoSchema } from '../../src/contracts/schemas.js';
import { toReviewDto } from '../../src/modules/reviews/review.mapper.js';
import type { ReviewRecord } from '../../src/modules/reviews/review.repository.js';

const record: ReviewRecord = {
  id: '665f1c2e8a3b4c5d6e7f8091',
  movieId: '665f1c2e8a3b4c5d6e7f8092',
  userId: '665f1c2e8a3b4c5d6e7f8093',
  userName: 'Dana Levi',
  rating: 4,
  text: 'Smart.',
  createdAt: new Date('2026-12-17T09:30:00.000Z'),
  updatedAt: new Date('2026-12-17T10:00:00.000Z'),
};

describe('toReviewDto', () => {
  it('maps a record to the ReviewDto of the contract', () => {
    const dto = toReviewDto(record);
    expect(dto).toEqual({
      id: record.id,
      movieId: record.movieId,
      user: { id: record.userId, name: 'Dana Levi' },
      rating: 4,
      text: 'Smart.',
      createdAt: '2026-12-17T09:30:00.000Z',
      updatedAt: '2026-12-17T10:00:00.000Z',
    });
    expect(() => ReviewDtoSchema.parse(dto)).not.toThrow();
  });
});

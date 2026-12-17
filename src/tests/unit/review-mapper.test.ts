import { ReviewDtoSchema } from '../../contracts/schemas';
import { toReviewDto } from '../../modules/reviews/review.mapper';
import type { ReviewRecord } from '../../modules/reviews/review.repository';

const record: ReviewRecord = {
  id: '665f1c2e8a3b4c5d6e7f8091',
  movieId: '665f1c2e8a3b4c5d6e7f8092',
  userId: '665f1c2e8a3b4c5d6e7f8093',
  rating: 4,
  text: 'Smart.',
  createdAt: new Date('2026-12-17T09:30:00.000Z'),
  updatedAt: new Date('2026-12-17T10:00:00.000Z'),
};

describe('toReviewDto', () => {
  it('maps a record to the ReviewDto of the contract', () => {
    const dto = toReviewDto(record, 'Dana Levi');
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

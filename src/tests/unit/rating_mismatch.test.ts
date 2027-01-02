import { SENTIMENTS, Sentiment } from '../../contracts/analysis';
import { ratingMismatch } from '../../services/rating_mismatch';

const pairs = [1, 2, 3, 4, 5].flatMap((rating) =>
  SENTIMENTS.map((sentiment): [number, Sentiment] => [rating, sentiment]),
);
const mismatched = ['1 positive', '2 positive', '4 negative', '5 negative'];

describe('ratingMismatch (E05-REQ-03)', () => {
  test.each(pairs)('rating %d with a %s text', (rating, sentiment) => {
    expect(ratingMismatch(rating, sentiment)).toBe(mismatched.includes(`${rating} ${sentiment}`));
  });
});

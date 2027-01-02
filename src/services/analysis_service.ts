import { PipelineStage } from 'mongoose';
import { SENTIMENTS } from '../contracts/analysis';
import { ratingMismatch } from './rating_mismatch';

// The rule as data, so that the database and the code follow the same one.
const MISMATCHES = [1, 2, 3, 4, 5].flatMap((rating) =>
  SENTIMENTS.filter((sentiment) => ratingMismatch(rating, sentiment)).map((sentiment) => [
    rating,
    sentiment,
  ]),
);

const mismatchOf = (rating: unknown, sentiment: unknown) => ({
  $in: [[rating, sentiment], { $literal: MISMATCHES }],
});

/**
 * The update of an edited review, as one write. A new text makes the analysis pending; a new
 * rating only computes the mismatch of a finished analysis again; the same values change nothing.
 * The model does not validate an update of this kind: the caller has done it.
 */
export function editedReview(changes: { rating?: number; text?: string }): PipelineStage.Set[] {
  // $literal: a text may start with a $, and must not be read as an expression.
  const rating = changes.rating === undefined ? '$rating' : { $literal: changes.rating };
  const text = changes.text === undefined ? '$text' : { $literal: changes.text };
  const newText = { $ne: ['$text', text] };
  const newRating = { $ne: ['$rating', rating] };
  const sameText = {
    $cond: [
      { $eq: ['$analysis.status', 'done'] },
      {
        $mergeObjects: ['$analysis', { ratingMismatch: mismatchOf(rating, '$analysis.sentiment') }],
      },
      '$analysis',
    ],
  };
  return [
    {
      $set: {
        rating,
        text,
        updatedAt: { $cond: [{ $or: [newText, newRating] }, new Date(), '$updatedAt'] },
        analysis: { $cond: [newText, { $literal: { status: 'pending' } }, sameText] },
      },
    },
  ];
}

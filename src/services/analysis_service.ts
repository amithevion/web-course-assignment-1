import { PipelineStage, Types } from 'mongoose';
import { AnalyzerError, AnalyzerName, AnalyzerRun, SENTIMENTS } from '../contracts/analysis';
import Review from '../models/review_model';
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

const PENDING = { $set: { analysis: { status: 'pending' as const } } };
// An analysis is no edit of the review, so it does not change updatedAt.
const KEEP_DATES = { timestamps: false };

export interface PendingReview {
  _id: Types.ObjectId;
  text: string;
}

export const oldestPending = (): Promise<PendingReview | null> =>
  Review.findOne({ 'analysis.status': 'pending' }, { text: 1 })
    .sort({ createdAt: 1, _id: 1 })
    .lean()
    .exec();

/**
 * Writes the end of an analysis. A review that was deleted, edited or finished in the meantime
 * does not match. Past the model, which would trim the text of the filter: a stored text with
 * spaces around it would then never match, and be analysed again and again.
 */
async function finish({ _id, text }: PendingReview, analysis: object): Promise<void> {
  await Review.collection.updateOne({ _id, text, 'analysis.status': 'pending' }, [
    { $set: { analysis } },
  ]);
}

export async function saveResult(
  review: PendingReview,
  analyzer: AnalyzerName,
  { findings, model, promptVersion }: AnalyzerRun,
): Promise<void> {
  const { aspects, spoiler, sentiment } = findings;
  const found = {
    status: 'done',
    aspects,
    spoiler,
    sentiment,
    analyzer,
    model,
    promptVersion,
    analyzedAt: new Date(),
  };
  // The rating is read in the write itself: it may have changed during the analysis.
  const ratingMismatch = mismatchOf('$rating', { $literal: sentiment });
  await finish(review, { $mergeObjects: [{ $literal: found }, { ratingMismatch }] });
}

export async function saveFailure(
  review: PendingReview,
  error: AnalyzerError['code'],
): Promise<void> {
  await finish(review, { $literal: { status: 'failed', error } });
}

/** At the start of the server: reviews from before the feature, and those the model was down for. */
export async function markUnfinished(): Promise<void> {
  const unfinished = { $or: [{ analysis: null }, { 'analysis.error': 'unavailable' as const }] };
  await Review.updateMany(unfinished, PENDING, KEEP_DATES);
}

/** Marks every review that has no analysis of this version, and gives their number. */
export async function markForReanalysis(analyzer: AnalyzerName): Promise<number> {
  const { modifiedCount } = await Review.updateMany(
    { 'analysis.status': { $ne: 'pending' }, 'analysis.analyzer': { $ne: analyzer } },
    PENDING,
    KEEP_DATES,
  );
  return modifiedCount;
}

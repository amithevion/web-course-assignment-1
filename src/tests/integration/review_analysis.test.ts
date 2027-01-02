import mongoose from 'mongoose';
import appPromise from '../../app';
import { Sentiment, SENTIMENTS } from '../../contracts/analysis';
import { MovieRatings } from '../../contracts/ports';
import { getMovieRatings, setMovieRatings } from '../../contracts/registry';
import reviewController from '../../controllers/review_controller';
import Review from '../../models/review_model';
import { analysisSchema } from '../../schemas/analysis_schemas';
import { ratingMismatch } from '../../services/rating_mismatch';

const MOVIE = 'a'.repeat(24);
const author = { _id: '1'.repeat(24), role: 'user' as const };
const pending = { status: 'pending' };
const silent = { label: 'not_mentioned', quote: null };

const done = (sentiment: Sentiment = 'mixed') => ({
  status: 'done',
  aspects: {
    acting: { label: 'positive', quote: 'Great acting' },
    plot: silent,
    directing: silent,
    cinematography: silent,
    music: silent,
  },
  spoiler: { hasSpoiler: false, reason: '' },
  sentiment,
  ratingMismatch: false,
  analyzer: 'rules',
  model: null,
  promptVersion: null,
  analyzedAt: new Date('2027-01-02T10:00:00Z'),
});
const failed = { status: 'failed', error: 'unavailable' };

let ratings: MovieRatings;

beforeAll(async () => {
  await appPromise;
  await Review.init();
  ratings = getMovieRatings();
  setMovieRatings({
    exists: async () => true,
    applyRatingDelta: async () => undefined,
    setRatingTotals: async () => undefined,
  });
});

beforeEach(async () => {
  await Review.deleteMany();
});

afterAll((done) => {
  setMovieRatings(ratings);
  mongoose.connection.close();
  done();
});

/** Writes a review past the model, as the server of assignment 1 or the worker left it. */
async function stored(analysis?: object, rating = 4, text = 'Great acting.') {
  const at = new Date('2027-01-01T10:00:00Z');
  const { insertedId } = await Review.collection.insertOne({
    movie: new mongoose.Types.ObjectId(MOVIE),
    user: new mongoose.Types.ObjectId(author._id),
    rating,
    text,
    createdAt: at,
    updatedAt: at,
    __v: 0,
    ...(analysis && { analysis }),
  });
  return insertedId.toHexString();
}

const raw = async (id: string) =>
  (await Review.collection.findOne({ _id: new mongoose.Types.ObjectId(id) }))!;

async function edit(id: string, changes: { rating?: number; text?: string }) {
  const outcome = await reviewController.updateReview(author, id, changes);
  if ('error' in outcome) throw new Error(outcome.error);
  return JSON.parse(JSON.stringify(outcome.value)) as Record<string, unknown>;
}

describe('a new review (E06-REQ-01)', () => {
  test('is saved and sent as pending', async () => {
    const outcome = await reviewController.createReview(author, {
      movie: MOVIE,
      rating: 4,
      text: 'Great acting.',
    });
    if ('error' in outcome) throw new Error(outcome.error);
    expect(JSON.parse(JSON.stringify(outcome.value)).analysis).toEqual(pending);
    expect((await raw(outcome.value._id.toHexString())).analysis).toEqual(pending);
  });
});

describe('the analysis of a stored review', () => {
  test.each([
    ['pending', pending],
    ['done', done()],
    ['failed', failed],
  ])('a %s one is read as the API schema describes it', async (_name, analysis) => {
    const review = await Review.findById(await stored(analysis));
    const { analysis: sent } = JSON.parse(JSON.stringify(review));
    expect(sent).toEqual(JSON.parse(JSON.stringify(analysis)));
    expect(analysisSchema.safeParse(sent).error).toBeUndefined();
  });

  test('a review from before the feature has none', async () => {
    const review = await Review.findById(await stored());
    expect(JSON.parse(JSON.stringify(review))).not.toHaveProperty('analysis');
  });

  test('the worker finds the oldest pending review by an index', async () => {
    expect(Review.schema.indexes().map(([fields]) => fields)).toContainEqual({
      'analysis.status': 1,
      createdAt: 1,
    });
  });
});

describe('the text is edited (E06-REQ-02)', () => {
  test.each([
    ['pending', pending],
    ['done', done()],
    ['failed', failed],
    ['missing', undefined],
  ])('a %s analysis becomes pending, with nothing left of the old one', async (_name, analysis) => {
    const id = await stored(analysis);
    const sent = await edit(id, { text: 'Dull acting.' });
    expect(sent).toMatchObject({ text: 'Dull acting.', rating: 4, analysis: pending });
    expect((await raw(id)).analysis).toEqual(pending);
  });

  test('happens in one write', async () => {
    const id = await stored(done());
    const update = jest.spyOn(Review, 'findByIdAndUpdate');
    await edit(id, { text: 'Dull acting.', rating: 2 });
    expect(update).toHaveBeenCalledTimes(1);
    update.mockRestore();
    expect(await raw(id)).toMatchObject({ text: 'Dull acting.', rating: 2, analysis: pending });
  });

  test.each([
    ['pending', pending],
    ['done', done()],
    ['failed', failed],
    ['missing', undefined],
  ])('the same text and rating sent again change nothing: %s', async (_name, analysis) => {
    const id = await stored(analysis);
    const before = await raw(id);
    await edit(id, { text: 'Great acting.' });
    await edit(id, { text: 'Great acting.', rating: 4 });
    expect(await raw(id)).toEqual(before);
  });

  test.each(['$rating', '$$ROOT', '{"$gt": ""}', 'a.b$c'])(
    'a text that looks like a query is only text: %s',
    async (text) => {
      const id = await stored(done());
      await edit(id, { text });
      expect(await raw(id)).toMatchObject({ text, rating: 4, analysis: pending });
    },
  );
});

describe('only the rating is edited (E06-REQ-03)', () => {
  test.each(
    SENTIMENTS.flatMap((sentiment) =>
      [1, 2, 3, 4, 5].map((rating) => [sentiment, rating] as const),
    ),
  )('%s with rating %i follows the mismatch rule', async (sentiment, rating) => {
    const mismatch = ratingMismatch(rating, sentiment);
    // From the opposite value, so that it is seen to change both ways.
    const id = await stored(
      { ...done(sentiment), ratingMismatch: !mismatch },
      rating === 3 ? 4 : 3,
    );
    await edit(id, { rating });
    const { analysis } = await raw(id);
    expect(analysis).toEqual({ ...done(sentiment), ratingMismatch: mismatch });
  });

  test.each([
    ['pending', pending],
    ['failed', failed],
  ])('a %s analysis does not change', async (_name, analysis) => {
    const id = await stored(analysis);
    await edit(id, { rating: 1 });
    expect(await raw(id)).toMatchObject({ rating: 1, analysis });
    expect((await raw(id)).analysis).toEqual(analysis);
  });

  test('a review without an analysis gets none', async () => {
    const id = await stored();
    await edit(id, { rating: 1 });
    expect(await raw(id)).not.toHaveProperty('analysis');
  });

  test('moves updatedAt', async () => {
    const id = await stored(done());
    const before = Date.now();
    await edit(id, { rating: 1 });
    expect((await raw(id)).updatedAt.getTime()).toBeGreaterThanOrEqual(before);
  });
});

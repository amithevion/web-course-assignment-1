import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { createAnalyzer } from '../../analyzers';
import { ASPECTS } from '../../contracts/analysis';
import { MovieDetailsSchema, MovieSchema, ReviewSchema } from '../../contracts/schemas';
import { analysisSchema, aspectSummarySchema } from '../../schemas/analysis_schemas';

const review = {
  _id: '665f1c2e8a3b4c5d6e7f8091',
  movie: '665f1c2e8a3b4c5d6e7f8092',
  user: '665f1c2e8a3b4c5d6e7f8093',
  rating: 5,
  text: 'Great acting, but the plot was a mess.',
  createdAt: '2026-12-17T09:30:00.000Z',
  updatedAt: '2026-12-17T09:30:00.000Z',
  __v: 0,
};
const silent = { label: 'not_mentioned', quote: null };
const done = {
  status: 'done',
  aspects: {
    acting: { label: 'positive', quote: 'Great acting' },
    plot: { label: 'negative', quote: 'the plot was a mess' },
    directing: silent,
    cinematography: silent,
    music: silent,
  },
  spoiler: { hasSpoiler: false, reason: 'It gives opinions and no plot events.' },
  sentiment: 'mixed',
  ratingMismatch: false,
  analyzer: 'llm-improved',
  model: 'llama3.1:8b',
  promptVersion: 'improved-1',
  analyzedAt: '2026-12-17T09:30:05.000Z',
};
const counts = { positive: 14, negative: 3, mixed: 0 };
const summary = {
  analyzedReviews: 17,
  totalReviews: 20,
  aspects: Object.fromEntries(ASPECTS.map((aspect) => [aspect, counts])),
};

describe('the analysis of a review in the API', () => {
  test.each([
    ['pending', { status: 'pending' }],
    ['done', done],
    ['failed, model down', { status: 'failed', error: 'unavailable' }],
    ['failed, broken answer', { status: 'failed', error: 'invalid_output' }],
  ])('can be %s', (_name, analysis) => {
    expect(analysisSchema.parse(analysis)).toEqual(analysis);
  });

  test('holds what an analyzer found, also from the rules, which have no model', async () => {
    const { findings } = await createAnalyzer('rules').analyze(review.text);
    const stored = { ...done, ...findings, analyzer: 'rules', model: null, promptVersion: null };
    expect(analysisSchema.parse(stored)).toEqual(stored);
  });

  test.each([
    ['an unknown status', { status: 'queued' }],
    ['done without its findings', { status: 'done' }],
    ['an unknown error', { status: 'failed', error: 'timeout' }],
    [
      '"" instead of null for no quote',
      { ...done, aspects: { ...done.aspects, music: { ...silent, quote: '' } } },
    ],
    [
      'a mentioned aspect without a quote',
      { ...done, aspects: { ...done.aspects, music: { label: 'positive', quote: null } } },
    ],
    [
      'a mentioned aspect with a blank quote',
      { ...done, aspects: { ...done.aspects, music: { label: 'mixed', quote: '  ' } } },
    ],
    [
      'a silent aspect with a quote',
      { ...done, aspects: { ...done.aspects, music: { ...silent, quote: 'Great acting' } } },
    ],
    ['a spoiler without a reason', { ...done, spoiler: { hasSpoiler: true, reason: '  ' } }],
  ])('is not %s', (_name, analysis) => {
    expect(analysisSchema.safeParse(analysis).success).toBe(false);
  });

  test('is optional on a review', () => {
    expect(ReviewSchema.parse(review)).toEqual(review);
    expect(ReviewSchema.parse({ ...review, analysis: done })).toEqual({
      ...review,
      analysis: done,
    });
  });
});

describe('the aspect summary of a movie', () => {
  const movie = {
    _id: '665f1c2e8a3b4c5d6e7f8092',
    title: 'Arrival',
    releaseYear: 2016,
    genres: ['Drama'],
    director: 'Denis Villeneuve',
    actors: [],
    description: '',
    createdBy: '665f1c2e8a3b4c5d6e7f8093',
    ratingCount: 20,
    ratingSum: 80,
    averageRating: 4,
    createdAt: '2026-12-17T09:30:00.000Z',
    updatedAt: '2026-12-17T09:30:00.000Z',
    __v: 0,
  };

  test('counts the labels of every aspect over the analysed reviews', () => {
    expect(aspectSummarySchema.parse(summary)).toEqual(summary);
    const partial = { ...summary, aspects: { acting: counts } };
    expect(aspectSummarySchema.safeParse(partial).success).toBe(false);
  });

  test('is optional on the movie details, and not part of a listed movie', () => {
    expect(MovieDetailsSchema.parse(movie)).toEqual(movie);
    const detailed = { ...movie, aspectSummary: summary };
    expect(MovieDetailsSchema.parse(detailed)).toEqual(detailed);
    expect(MovieSchema.parse(detailed)).toEqual(movie);
  });

  test('documents the analysis and the summary as optional', () => {
    const local = new OpenAPIRegistry();
    local.register('Review', ReviewSchema);
    local.register('MovieDetails', MovieDetailsSchema);
    const json = JSON.stringify(
      new OpenApiGeneratorV3(local.definitions).generateDocument({
        openapi: '3.0.3',
        info: { title: 't', version: '1' },
      }),
    );
    expect(json).toContain('"analysis":');
    expect(json).toContain('"aspectSummary":');
    for (const required of json.match(/"required":\[[^\]]*\]/g)!) {
      expect(required).not.toMatch(/"(analysis|aspectSummary)"/);
    }
  });
});

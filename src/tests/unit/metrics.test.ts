import { score } from '../../../eval/metrics';
import { CaseRun, LabelledReview } from '../../../eval/types';
import { AnalyzerRun, Aspect, AspectLabel, ASPECTS, Findings } from '../../contracts/analysis';

type Answers = Partial<Record<Aspect, [AspectLabel, string | null]>>;

const aspectsOf = (answers: Answers) =>
  Object.fromEntries(
    ASPECTS.map((aspect) => {
      const [label, quote] = answers[aspect] ?? ['not_mentioned', null];
      return [aspect, { label, quote }];
    }),
  ) as Findings['aspects'];

interface Case extends Partial<Omit<LabelledReview['expected'], 'aspects'>> {
  rating?: number;
  aspects?: Answers;
}

const labelled = (id: string, { rating = 3, aspects = {}, ...expected }: Case = {}) =>
  ({
    id,
    rating,
    text: 'The text is not used here.',
    expected: {
      aspects: aspectsOf(aspects),
      hasSpoiler: false,
      sentiment: 'neutral',
      ratingMismatch: false,
      ...expected,
    },
  }) satisfies LabelledReview;

interface Answer extends Partial<Omit<AnalyzerRun, 'findings'>> {
  aspects?: Answers;
  hasSpoiler?: boolean;
  sentiment?: Findings['sentiment'];
  repeat?: number;
  latencyMs?: number;
}

const answered = (caseId: string, answer: Answer = {}): CaseRun => {
  const { aspects = {}, hasSpoiler = false, sentiment = 'neutral', ...rest } = answer;
  const { repeat = 1, latencyMs = 10, ...run } = rest;
  return {
    caseId,
    repeat,
    latencyMs,
    error: null,
    result: {
      findings: { aspects: aspectsOf(aspects), spoiler: { hasSpoiler, reason: '' }, sentiment },
      model: null,
      promptVersion: null,
      attempts: 1,
      rejectedQuotes: 0,
      promptTokens: 0,
      outputTokens: 0,
      ...run,
    },
  };
};

const failed = (caseId: string, repeat = 1, latencyMs = 10): CaseRun => ({
  caseId,
  repeat,
  latencyMs,
  result: null,
  error: 'invalid_output',
});

describe('score: valid answers (E06-REQ-13)', () => {
  test('counts the first try and the retry over all runs, a failed one included', () => {
    const runs = [
      answered('a'),
      answered('a', { repeat: 2, attempts: 2 }),
      answered('a', { repeat: 3 }),
      failed('a', 4),
    ];
    expect(score([labelled('a')], runs)).toMatchObject({
      validFirstTry: 0.5,
      validAfterRetry: 0.75,
    });
  });
});

describe('score: aspects (E06-REQ-13)', () => {
  test('pools the aspects of all runs, and takes the mean of the F1 of the four labels', () => {
    const cases = [
      labelled('a', { aspects: { acting: ['positive', 'x'], plot: ['negative', 'y'] } }),
      labelled('b', { aspects: { music: ['positive', 'z'] } }),
    ];
    const runs = [
      answered('a', { aspects: { acting: ['positive', 'x'], plot: ['positive', 'y'] } }),
      answered('b'),
    ];
    const metrics = score(cases, runs);
    // 8 of 10: plot of a and music of b are wrong.
    expect(metrics.aspectAccuracy).toBeCloseTo(0.8);
    // positive: 1 hit, 1 false alarm, 1 miss = 0.5. negative: 0. mixed: never there = 0.
    // not_mentioned: 7 hits and 1 false alarm = 14/15.
    expect(metrics.aspectMacroF1).toBeCloseTo((0.5 + 0 + 0 + 14 / 15) / 4);
  });

  test('is 1 when every label is there and right', () => {
    const aspects: Answers = {
      acting: ['positive', 'a'],
      plot: ['negative', 'b'],
      music: ['mixed', 'c'],
    };
    const metrics = score([labelled('a', { aspects })], [answered('a', { aspects })]);
    expect(metrics).toMatchObject({ aspectAccuracy: 1, aspectMacroF1: 1 });
  });

  test('counts a failed run as a miss of every labelled value', () => {
    const metrics = score([labelled('a')], [answered('a'), failed('a', 2)]);
    expect(metrics.aspectAccuracy).toBe(0.5);
    // not_mentioned: 5 hits and 5 misses = 10/15; the other labels are never there.
    expect(metrics.aspectMacroF1).toBeCloseTo(10 / 15 / 4);
  });
});

describe('score: sentiment, spoiler and mismatch (E06-REQ-13)', () => {
  test('counts the sentiment over all runs, a failed one as wrong', () => {
    const cases = [labelled('a', { sentiment: 'positive' })];
    const runs = [
      answered('a', { sentiment: 'positive' }),
      answered('a', { repeat: 2, sentiment: 'mixed' }),
      failed('a', 3),
      answered('a', { repeat: 4, sentiment: 'positive' }),
    ];
    expect(score(cases, runs).sentimentAccuracy).toBe(0.5);
  });

  test('gives precision, recall and F1 of the spoiler verdict', () => {
    const cases = [
      labelled('a', { hasSpoiler: true }),
      labelled('b', { hasSpoiler: true }),
      labelled('c'),
      labelled('d'),
      labelled('e', { hasSpoiler: true }),
    ];
    const runs = [
      answered('a', { hasSpoiler: true }),
      answered('b', { hasSpoiler: true }),
      answered('c', { hasSpoiler: true }),
      answered('d'),
      answered('e'),
    ];
    const { spoiler } = score(cases, runs);
    expect(spoiler.precision).toBeCloseTo(2 / 3);
    expect(spoiler.recall).toBeCloseTo(2 / 3);
    expect(spoiler.f1).toBeCloseTo(2 / 3);
  });

  test('counts a failed run as the opposite of the label', () => {
    const cases = [labelled('a', { hasSpoiler: true }), labelled('b')];
    const hit = answered('a', { hasSpoiler: true });
    const missed = score(cases, [hit, failed('a', 2)]);
    expect(missed.spoiler).toMatchObject({ precision: 1, recall: 0.5 });
    const falseAlarm = score(cases, [hit, failed('b')]);
    expect(falseAlarm.spoiler).toMatchObject({ precision: 0.5, recall: 1 });
    expect(falseAlarm.mismatch).toEqual({ precision: 0, recall: 0, f1: 0 });
  });

  test('compares the mismatch rule with the label of a person, not with the labelled sentiment', () => {
    const cases = [
      labelled('a', { rating: 5, sentiment: 'negative', ratingMismatch: true }),
      labelled('b', { rating: 5, sentiment: 'negative', ratingMismatch: false }),
      labelled('c', { rating: 1, sentiment: 'mixed', ratingMismatch: true }),
    ];
    const runs = [
      answered('a', { sentiment: 'negative' }),
      answered('b', { sentiment: 'negative' }),
      answered('c', { sentiment: 'mixed' }),
    ];
    expect(score(cases, runs).mismatch).toEqual({ precision: 0.5, recall: 0.5, f1: 0.5 });
  });
});

describe('score: quotes (E06-REQ-13)', () => {
  test('counts the accepted quotes out of all that the model gave', () => {
    const runs = [
      answered('a', { aspects: { acting: ['positive', 'x'], plot: ['mixed', 'y'] } }),
      answered('a', { repeat: 2, aspects: { plot: ['mixed', 'y'] }, rejectedQuotes: 2 }),
      failed('a', 3),
    ];
    expect(score([labelled('a')], runs).quotesFound).toBe(0.6);
  });

  test.each([
    ['the same words in another case and with other marks', 'Great acting!', 'great ACTING', 1],
    ['half of the words', 'the acting is great', 'acting great', 2 / 3],
    ['no shared word', 'great acting', 'weak plot', 0],
    ['a repeated word, which counts once for each time', 'very very good', 'very good', 0.8],
    ['a curly and a straight apostrophe', 'It doesn’t land', "it doesn't land", 1],
    ['Hebrew', 'המשחק מצוין', 'המשחק', 2 / 3],
    ['a Hebrew geresh and an apostrophe', 'צ׳ייסר מצוין', "צ'ייסר מצוין", 1],
    ['no words at all', '👍', '👍', 0],
  ])('the overlap with %s', (_name, given, expected, overlap) => {
    const cases = [labelled('a', { aspects: { acting: ['positive', expected] } })];
    const runs = [answered('a', { aspects: { acting: ['positive', given] } })];
    expect(score(cases, runs).quoteOverlap).toBeCloseTo(overlap);
  });

  test('takes the overlap only where both have a quote, whatever the label', () => {
    const cases = [labelled('a', { aspects: { acting: ['positive', 'x'], plot: ['mixed', 'y'] } })];
    const runs = [answered('a', { aspects: { acting: ['mixed', 'x'], music: ['mixed', 'z'] } })];
    expect(score(cases, [...runs, failed('a', 2)]).quoteOverlap).toBe(1);
  });
});

describe('score: latency, tokens and stability (E06-REQ-13)', () => {
  test('takes the latencies of all runs, a failed one included', () => {
    const runs = [30, 10, 20].map((latencyMs, at) => answered('a', { repeat: at + 1, latencyMs }));
    expect(score([labelled('a')], runs)).toMatchObject({ latencyMedianMs: 20, latencyP95Ms: 30 });
    expect(score([labelled('a')], [...runs, failed('a', 4, 100)])).toMatchObject({
      latencyMedianMs: 25,
      latencyP95Ms: 100,
    });
  });

  test('p95 is the nearest rank: the 19th of 20', () => {
    const runs = Array.from({ length: 20 }, (_, at) =>
      answered('a', { repeat: at + 1, latencyMs: 20 - at }),
    );
    expect(score([labelled('a')], runs).latencyP95Ms).toBe(19);
  });

  test('averages the tokens over the finished runs', () => {
    const runs = [
      answered('a', { promptTokens: 100, outputTokens: 10 }),
      answered('a', { repeat: 2, promptTokens: 300, outputTokens: 20 }),
      failed('a', 3),
    ];
    expect(score([labelled('a')], runs)).toMatchObject({
      promptTokensPerReview: 200,
      outputTokensPerReview: 15,
    });
  });

  test('gives the share of cases with the same labels, spoiler and sentiment in all runs', () => {
    const ids = ['same', 'aspect', 'spoiler', 'sentiment', 'failed'];
    const runs = ids.flatMap((id) => [
      answered(id, { aspects: { plot: ['mixed', 'one quote'] } }),
      ...(id === 'failed' ? [failed(id, 2)] : []),
    ]);
    runs.push(
      // Another quote and another number of tokens are no difference.
      answered('same', { repeat: 2, aspects: { plot: ['mixed', 'another'] }, outputTokens: 9 }),
      answered('aspect', { repeat: 2, aspects: { plot: ['negative', 'one quote'] } }),
      answered('spoiler', { repeat: 2, aspects: { plot: ['mixed', 'q'] }, hasSpoiler: true }),
      answered('sentiment', { repeat: 2, aspects: { plot: ['mixed', 'q'] }, sentiment: 'mixed' }),
    );
    expect(
      score(
        ids.map((id) => labelled(id)),
        runs,
      ).stableCases,
    ).toBe(0.2);
  });
});

describe('score: the edges (E06-REQ-13)', () => {
  const numbers = (value: unknown): number[] =>
    typeof value === 'number' ? [value] : Object.values(value as object).flatMap(numbers);

  test.each([
    ['no runs', []],
    ['only failed runs', [failed('a', 1, 0)]],
  ])('gives 0 and never NaN with %s', (_name, runs) => {
    const values = numbers(score([labelled('a')], runs));
    expect(values).toHaveLength(18);
    expect(values.every((value) => value === 0)).toBe(true);
  });

  test('refuses a run of a case that is not in the dataset', () => {
    expect(() => score([labelled('a')], [answered('b')])).toThrow('b is not in the dataset.');
  });
});

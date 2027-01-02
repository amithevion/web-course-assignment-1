import { join } from 'node:path';
import { loadDataset } from '../../../eval/dataset';
import { checkGate, loadThresholds } from '../../../eval/gate';
import { score } from '../../../eval/metrics';
import { createAnalyzer } from '../../analyzers';
import { groundedQuote } from '../../analyzers/grounding';
import { AspectLabel, ASPECTS, Sentiment } from '../../contracts/analysis';
import { analysisSchema } from '../../schemas/analysis_schemas';

const analyze = async (text: string) => (await createAnalyzer('rules').analyze(text)).findings;
/** Only the aspects that the review mentions. */
const mentioned = async (text: string) =>
  Object.fromEntries(
    Object.entries((await analyze(text)).aspects).filter(
      ([, { label }]) => label !== 'not_mentioned',
    ),
  );

describe('the rules version: aspects (E06-REQ-13)', () => {
  test.each<[string, string, AspectLabel, string]>([
    ['Superb performances all round.', 'acting', 'positive', 'Superb performances all round'],
    ['The story is a predictable bore.', 'plot', 'negative', 'The story is a predictable bore'],
    ['Confident, inspired directing.', 'directing', 'positive', 'inspired directing'],
    ['I hated the camera work.', 'cinematography', 'negative', 'I hated the camera work'],
    ['An unforgettable soundtrack', 'music', 'positive', 'An unforgettable soundtrack'],
  ])('%s', async (text, aspect, label, quote) => {
    expect(await mentioned(text)).toEqual({ [aspect]: { label, quote } });
  });

  test('judges each part of a sentence on its own', async () => {
    expect(
      await mentioned('Great acting, but the plot was a mess and the music is lovely.'),
    ).toEqual({
      acting: { label: 'positive', quote: 'Great acting' },
      plot: { label: 'negative', quote: 'the plot was a mess' },
      music: { label: 'positive', quote: 'the music is lovely' },
    });
  });

  test('keeps one opinion on two aspects, or two opinions on one, together', async () => {
    expect(await mentioned('The music and the camera work are brilliant.')).toEqual({
      music: { label: 'positive', quote: 'The music and the camera work are brilliant' },
      cinematography: { label: 'positive', quote: 'The music and the camera work are brilliant' },
    });
    expect(await mentioned('A slow and boring story.')).toEqual({
      plot: { label: 'negative', quote: 'A slow and boring story' },
    });
  });

  test('is mixed with praise and blame, and quotes both when one sentence holds them', async () => {
    expect(await mentioned('A clever story, but the ending is weak.')).toEqual({
      plot: { label: 'mixed', quote: 'A clever story, but the ending is weak' },
    });
    expect(await mentioned('A clever story. I left early. The ending is weak.')).toEqual({
      plot: { label: 'mixed', quote: 'A clever story' },
    });
  });

  test('a lukewarm opinion on an aspect is mixed', async () => {
    expect(await mentioned('The plot is okay.')).toEqual({
      plot: { label: 'mixed', quote: 'The plot is okay' },
    });
  });

  test.each([
    'The story follows a cook who opens a restaurant.',
    'The cast has nine people and the music is by a trio.',
    'I liked it a lot.',
    'The underscored castle plotted against the actorish.',
  ])(
    'does not take an aspect without an opinion, or an opinion without an aspect: %s',
    async (text) => {
      expect(await mentioned(text)).toEqual({});
    },
  );
});

describe('the rules version: negation (E06-REQ-13)', () => {
  test.each<[string, AspectLabel]>([
    ['The acting is not bad.', 'positive'],
    ['The acting isn’t very good.', 'negative'],
    ["The acting wasn't a disaster.", 'positive'],
    ['The acting is never convincing.', 'negative'],
    ['The acting is not only good.', 'positive'],
    ['Not for me. Good acting.', 'positive'],
    ["The acting isn't just good.", 'positive'],
    ['No doubt the best acting of the year.', 'positive'],
    ['The acting is bad as well.', 'negative'],
    ['The acting is a cliché.', 'negative'],
  ])('%s', async (text, label) => {
    expect((await analyze(text)).aspects.acting.label).toBe(label);
  });
});

describe('the rules version: the whole review (E06-REQ-13)', () => {
  test.each<[string, Sentiment]>([
    ['A wonderful film. I loved it.', 'positive'],
    ['A tedious film. What a waste of time.', 'negative'],
    ['Great start, terrible finish.', 'mixed'],
    ['Great start, lovely middle, superb ending, one weak joke.', 'positive'],
    ['It is about a family and lasts two hours.', 'neutral'],
    ['It was okay.', 'neutral'],
    ['סרט מדהים.', 'neutral'],
  ])('%s', async (text, sentiment) => {
    expect((await analyze(text)).sentiment).toBe(sentiment);
  });
});

describe('the rules version: spoilers (E06-REQ-13)', () => {
  test.each([
    ['It turns out the gardener is her father.', 'turns out'],
    ['I cried when the captain dies at the end.', 'dies at the end'],
    ['The killer is the quiet neighbour.', 'The killer is'],
    ['The twist is that they never left the house.', 'The twist is that'],
    ['They were dead all along.', 'all along'],
  ])('%s', async (text, words) => {
    const { spoiler } = await analyze(text);
    expect(spoiler.hasSpoiler).toBe(true);
    expect(spoiler.reason).toContain(`"${words}"`);
  });

  test.each([
    'No spoilers here: a cook opens a restaurant.',
    'SPOILER ALERT! Just kidding, go and see it.',
    'The twist is clever and the ending is lovely.',
    'It turned out great.',
    'The killer is superbly acted.',
    'In the end, they made a great film.',
  ])('a warning or an opinion is not a spoiler: %s', async (text) => {
    expect((await analyze(text)).spoiler).toEqual({ hasSpoiler: false, reason: '' });
  });
});

describe('the rules version: the result (E06-REQ-13)', () => {
  test('names no model, costs no tokens and rejects no quote', async () => {
    const analyzer = createAnalyzer('rules');
    expect(analyzer.name).toBe('rules');
    expect(await analyzer.analyze('Meh.')).toEqual({
      findings: await analyze('Meh.'),
      model: null,
      promptVersion: null,
      attempts: 1,
      rejectedQuotes: 0,
      promptTokens: 0,
      outputTokens: 0,
    });
  });

  test('ends in time on 2,000 characters of anything', async () => {
    for (const part of ['a', ' ', ', ', 'not ', 'and ', 'great acting and ', '. ', '\n']) {
      const started = performance.now();
      await analyze(part.repeat(2000 / part.length));
      expect(performance.now() - started).toBeLessThan(500);
    }
  });
});

describe('the rules version on the dev set (E06-REQ-13, the gate in CI)', () => {
  const { cases } = loadDataset(join(process.cwd(), 'eval/dataset/dev.json'));

  test.each(cases)('$id: a valid analysis whose quotes are all in the text', async ({ text }) => {
    const findings = await analyze(text);
    for (const aspect of ASPECTS) {
      const { quote } = findings.aspects[aspect];
      if (quote !== null) expect(groundedQuote(quote, text)).toBe(quote);
    }
    const stored = {
      ...findings,
      status: 'done',
      ratingMismatch: false,
      analyzer: 'rules',
      model: null,
      promptVersion: null,
      analyzedAt: new Date(0).toISOString(),
    };
    expect(analysisSchema.safeParse(stored).error).toBeUndefined();
  });

  test('is not worse than eval/thresholds.json allows', async () => {
    const analyzer = createAnalyzer('rules');
    const runs = await Promise.all(
      cases.map(async ({ id, text }) => ({
        caseId: id,
        repeat: 1,
        latencyMs: 0,
        result: await analyzer.analyze(text),
        error: null,
      })),
    );
    const thresholds = loadThresholds(join(process.cwd(), 'eval/thresholds.json'));
    const { checked, failures } = checkGate(thresholds!, [
      { name: 'rules', metrics: score(cases, runs) },
    ]);
    expect(failures).toEqual([]);
    expect(checked).toBeGreaterThan(0);
  });
});

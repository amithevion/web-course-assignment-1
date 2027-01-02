import { z } from 'zod';
import { ASPECTS } from '../../contracts/analysis';
import { findingsSchema } from '../../schemas/analysis_schemas';

const silent = { quote: '', label: 'not_mentioned' };
const answer = {
  aspects: {
    acting: { quote: 'Great acting', label: 'positive' },
    plot: { quote: 'the plot was a mess', label: 'negative' },
    directing: silent,
    cinematography: silent,
    music: { quote: 'the score', label: 'mixed' },
  },
  spoiler: { reason: 'It gives opinions and no plot events.', hasSpoiler: false },
  sentiment: 'mixed',
};

const withActing = (acting: unknown) => ({
  ...answer,
  aspects: { ...answer.aspects, acting },
});
const without = (object: object, key: string) =>
  Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));

describe('the model answer schema (E05-REQ-02)', () => {
  test('accepts an answer of the agreed shape, with "" for an aspect that is not mentioned', () => {
    expect(findingsSchema.parse(answer)).toEqual(answer);
  });

  test('accepts a quote on an aspect that is not mentioned', () => {
    const extra = withActing({ quote: 'Great acting', label: 'not_mentioned' });
    expect(findingsSchema.safeParse(extra).success).toBe(true);
  });

  test.each(['positive', 'negative', 'mixed'])('rejects a %s aspect without a quote', (label) => {
    for (const quote of ['', '   ']) {
      expect(findingsSchema.safeParse(withActing({ quote, label })).success).toBe(false);
    }
  });

  test('names the aspect that has no quote, for the retry message', () => {
    const result = findingsSchema.safeParse(withActing({ quote: '', label: 'positive' }));
    expect(result.error?.issues[0]?.path).toEqual(['aspects', 'acting', 'quote']);
  });

  test('rejects a spoiler without a reason, and names the reason', () => {
    for (const reason of ['', '   ']) {
      const result = findingsSchema.safeParse({
        ...answer,
        spoiler: { reason, hasSpoiler: true },
      });
      expect(result.error?.issues[0]?.path).toEqual(['spoiler', 'reason']);
    }
    const silentReason = { ...answer, spoiler: { reason: '', hasSpoiler: false } };
    expect(findingsSchema.safeParse(silentReason).success).toBe(true);
  });

  test('rejects an unknown label and an unknown sentiment', () => {
    expect(findingsSchema.safeParse(withActing({ quote: 'x', label: 'great' })).success).toBe(
      false,
    );
    expect(findingsSchema.safeParse({ ...answer, sentiment: 'angry' }).success).toBe(false);
  });

  test.each([
    ['aspects', without(answer, 'aspects')],
    ['spoiler', without(answer, 'spoiler')],
    ['sentiment', without(answer, 'sentiment')],
    ['an aspect', { ...answer, aspects: without(answer.aspects, 'music') }],
    ['a quote', withActing({ label: 'not_mentioned' })],
    ['a label', withActing({ quote: '' })],
    ['the spoiler reason', { ...answer, spoiler: { hasSpoiler: false } }],
    ['hasSpoiler', { ...answer, spoiler: { reason: 'No events.' } }],
  ])('rejects a missing %s', (_name, incomplete) => {
    expect(findingsSchema.safeParse(incomplete).success).toBe(false);
  });
});

describe('the JSON Schema sent to the model (AD-19)', () => {
  type Node = { properties: Record<string, Node>; required: string[]; [key: string]: unknown };
  const schema = z.toJSONSchema(findingsSchema) as unknown as Node;

  test('requires every field and allows no other', () => {
    expect(schema.type).toBe('object');
    expect(schema.required).toEqual(['aspects', 'spoiler', 'sentiment']);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.aspects!.required).toEqual([...ASPECTS]);
  });

  test('asks for the quote before the label and the reason before hasSpoiler', () => {
    for (const aspect of ASPECTS) {
      const node = schema.properties.aspects!.properties[aspect]!;
      expect(Object.keys(node.properties)).toEqual(['quote', 'label']);
      expect(node.required).toEqual(['quote', 'label']);
    }
    expect(Object.keys(schema.properties.spoiler!.properties)).toEqual(['reason', 'hasSpoiler']);
  });

  test('is written out in full, with no references and no length limits', () => {
    expect(JSON.stringify(schema)).not.toMatch(/\$ref|\$defs|maxLength|minLength/);
  });
});

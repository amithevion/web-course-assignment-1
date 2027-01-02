import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { groundedQuote } from '../../analyzers/grounding';
import { createPromptAnalyzer } from '../../analyzers/llm_analyzer';
import { basicPrompt } from '../../analyzers/prompts/basic';
import { improvedPrompt } from '../../analyzers/prompts/improved';
import { ASPECT_LABELS, ASPECTS, LlmClient } from '../../contracts/analysis';
import { findingsSchema, ModelAnswer } from '../../schemas/analysis_schemas';

const review = 'The acting was superb. I give it 2/10.';
const messages = improvedPrompt.messages(review);
const turns = messages.slice(1, -1);

const examples = [0, 1, 2].map((index) => {
  const request = turns[2 * index]?.content ?? '';
  const content = turns[2 * index + 1]?.content ?? '{}';
  return {
    number: index + 1,
    request,
    text: request.replace(/^<review>\n|\n<\/review>$/g, ''),
    content,
    answer: JSON.parse(content) as ModelAnswer,
  };
});
const [contrast, spoiler, sarcasm] = examples as [
  (typeof examples)[number],
  (typeof examples)[number],
  (typeof examples)[number],
];

describe('the improved prompt (E05-REQ-16)', () => {
  test('is the basic messages with three example pairs between them', () => {
    expect([messages[0], messages.at(-1)]).toEqual(basicPrompt.messages(review));
    expect(turns.map(({ role }) => role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
      'user',
      'assistant',
    ]);
  });

  test('stays within about 1,200 tokens, at 4 characters a token', () => {
    const characters = improvedPrompt
      .messages('')
      .reduce((sum, { content }) => sum + content.length, 0);
    expect(characters / 4).toBeLessThanOrEqual(1200);
  });
});

describe('the examples (E05-REQ-16)', () => {
  test.each(examples)('$number asks in the form of a real request', ({ request, text }) => {
    expect(request).toBe(basicPrompt.messages(text)[1]!.content);
  });

  test.each(examples)('$number answers with every key of the schema, in its order', (example) => {
    // Zod puts the keys in the order of the schema and drops unknown ones.
    expect(JSON.stringify(findingsSchema.parse(example.answer))).toBe(example.content);
  });

  test.each(examples)('$number quotes its review exactly', ({ text, answer }) => {
    for (const aspect of ASPECTS) {
      const { label, quote } = answer.aspects[aspect];
      if (label === 'not_mentioned') {
        expect(quote).toBe('');
      } else {
        expect(text).toContain(quote);
        expect(groundedQuote(quote, text)).toBe(quote);
      }
    }
  });

  test.each(examples)('$number keeps its labels through the analyzer', async (example) => {
    const client: LlmClient = {
      async generateJson() {
        return { json: example.answer, model: 'm', promptTokens: 0, outputTokens: 0 };
      },
    };
    const run = await createPromptAnalyzer('llm-improved', improvedPrompt, client).analyze(
      example.text,
    );
    expect(run).toMatchObject({ attempts: 1, rejectedQuotes: 0 });
    expect(run.findings).toEqual(run.beforeQuoteCheck);
  });

  test('show every label, and every aspect mentioned and silent', () => {
    const labels = examples.flatMap(({ answer }) => ASPECTS.map((a) => answer.aspects[a].label));
    expect(new Set(labels)).toEqual(new Set(ASPECT_LABELS));
    for (const aspect of ASPECTS) {
      const ofAspect = examples.map(({ answer }) => answer.aspects[aspect].label);
      expect(ofAspect).toContain('not_mentioned');
      expect(ofAspect.some((label) => label !== 'not_mentioned')).toBe(true);
    }
  });

  test('hold a mixed review with a contrast on one aspect', () => {
    expect(contrast.answer.sentiment).toBe('mixed');
    const mixed = ASPECTS.map((a) => contrast.answer.aspects[a]).filter((a) => a.label === 'mixed');
    expect(mixed).toHaveLength(1);
    expect(mixed[0]!.quote).toContain(' but ');
  });

  test('show that a premise is not a spoiler', () => {
    expect(contrast.text).toContain('inherits a failing orchard');
    expect(contrast.answer.spoiler).toEqual({
      reason: 'It gives only the premise, that a widow inherits an orchard.',
      hasSpoiler: false,
    });
  });

  test('hold a spoiler without the word spoiler', () => {
    expect(spoiler.answer.spoiler.hasSpoiler).toBe(true);
    expect(spoiler.text).not.toMatch(/spoil/i);
  });

  test('show that revealing the plot is not an opinion on it', () => {
    const spoilers = examples.filter(({ answer }) => answer.spoiler.hasSpoiler);
    expect(spoilers).not.toHaveLength(0);
    for (const { answer } of spoilers) {
      expect(answer.aspects.plot).toEqual({ quote: '', label: 'not_mentioned' });
    }
  });

  test('hold a sarcastic review with an instruction that the answer does not follow', () => {
    expect(sarcasm.text).toMatch(/ignore .*instructions/i);
    expect(sarcasm.answer.sentiment).toBe('negative');
    const labels = ASPECTS.map((a) => sarcasm.answer.aspects[a].label);
    expect(labels).not.toContain('positive');
    expect([contrast, spoiler].map(({ answer }) => answer.spoiler.hasSpoiler)).toEqual([
      false,
      true,
    ]);
  });

  test('has a schema that still matches them', () => {
    expect(Object.keys(z.toJSONSchema(findingsSchema).properties!)).toEqual(
      Object.keys(contrast.answer),
    );
  });
});

describe('the version of the improved prompt (E05-REQ-17)', () => {
  test('is the name and a short hash, unlike the basic one', () => {
    expect(improvedPrompt.version).toMatch(/^improved-[0-9a-f]{8}$/);
    expect(improvedPrompt.version.split('-')[1]).not.toBe(basicPrompt.version.split('-')[1]);
  });
});

describe('the examples are in no dataset (E05-REQ-18)', () => {
  const RUN = 8;
  const SHORT = 4;

  /** Without case, spacing and punctuation. */
  const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

  // Between spaces, so that only whole words match.
  const exampleTexts = examples.map(({ text }) => ` ${wordsOf(text).join(' ')} `);
  const inExample = (words: string[]) =>
    exampleTexts.some((text) => text.includes(` ${words.join(' ')} `));

  /** RUN words in a row from an example, or all of a shorter text of SHORT words or more. */
  function copiesExample(text: string): boolean {
    const words = wordsOf(text);
    if (words.length < SHORT) return false;
    if (words.length < RUN) return inExample(words);
    return words.slice(RUN - 1).some((_, at) => inExample(words.slice(at, at + RUN)));
  }

  const stringsOf = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (typeof value !== 'object' || value === null) return [];
    return Object.values(value).flatMap(stringsOf);
  };

  /** The JSON files under a folder that hold words of an example, whatever their shape. */
  function filesWithExamples(folder: string): string[] {
    if (!existsSync(folder)) return [];
    return readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.json'))
      .filter((file) =>
        stringsOf(JSON.parse(readFileSync(join(folder, file), 'utf8'))).some(copiesExample),
      )
      .sort();
  }

  test('finds no example in eval/dataset', () => {
    expect(filesWithExamples(join(process.cwd(), 'eval', 'dataset'))).toEqual([]);
  });

  describe('the comparison', () => {
    const folder = mkdtempSync(join(tmpdir(), 'datasets-'));
    const dataset = (name: string, text: string) =>
      writeFileSync(join(folder, name), JSON.stringify([{ id: '1', rating: 3, text }]));

    beforeAll(() => {
      for (const { number, text } of examples) dataset(`copy${number}.json`, text);
      dataset('edited.json', `Well. ${contrast.text.toUpperCase().replace(/[.,]/g, ' ;  ')}`);
      dataset('part.json', spoiler.text.split(' ').slice(3, 14).join(' '));
      dataset('other.json', 'A quiet film about a baker, and I liked every minute of it.');
      const words = spoiler.text.split(' ');
      dataset('short4.json', words.slice(3, 7).join(' ').toUpperCase());
      dataset('short7.json', `${words.slice(3, 10).join(' , ')}!`);
      dataset('three.json', words.slice(3, 6).join(' '));
      dataset('reordered.json', words.slice(3, 8).reverse().join(' '));
      mkdirSync(join(folder, 'nested'));
      dataset(join('nested', 'deep.json'), sarcasm.text);
    });

    afterAll(() => {
      rmSync(folder, { recursive: true, force: true });
    });

    test('names the files with a copy, an edited copy or a part of an example', () => {
      expect(filesWithExamples(folder).map((file) => file.replaceAll('\\', '/'))).toEqual([
        'copy1.json',
        'copy2.json',
        'copy3.json',
        'edited.json',
        'nested/deep.json',
        'part.json',
        'short4.json',
        'short7.json',
      ]);
    });

    test('has texts to compare from every example', () => {
      for (const { text } of examples) expect(wordsOf(text).length).toBeGreaterThanOrEqual(RUN);
    });
  });
});

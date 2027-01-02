import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadDataset } from '../../../eval/dataset';
import { LabelledReview } from '../../../eval/types';
import { ASPECTS, Findings } from '../../contracts/analysis';

const folder = mkdtempSync(join(tmpdir(), 'eval-dataset-'));
const file = join(folder, 'dev.json');

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

const silent = Object.fromEntries(
  ASPECTS.map((aspect) => [aspect, { label: 'not_mentioned', quote: null }]),
) as Findings['aspects'];

const review = (changes: Partial<LabelledReview> = {}): LabelledReview => ({
  id: 'dev-01',
  rating: 4,
  text: 'The acting was superb.',
  expected: {
    aspects: { ...silent, acting: { label: 'positive', quote: 'acting was superb' } },
    hasSpoiler: false,
    sentiment: 'positive',
    ratingMismatch: false,
  },
  ...changes,
});

const withActing = (acting: object) =>
  review({
    expected: { ...review().expected, aspects: { ...silent, acting } as Findings['aspects'] },
  });

const load = (content: unknown) => {
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return loadDataset(file);
};

describe('a dataset file (E05-REQ-19)', () => {
  test('is a list of labelled reviews, with a hash of what it holds', () => {
    const { cases, hash } = load([review(), review({ id: 'dev-02' })]);
    expect(cases).toEqual([review(), review({ id: 'dev-02' })]);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  test('keeps its hash when only the layout changes, as on Windows', () => {
    const { hash } = load([review()]);
    const laidOut = `\uFEFF${JSON.stringify([review()], null, 2).replace(/\n/g, '\r\n')}`;
    expect(load(laidOut).hash).toBe(hash);
    expect(load([review({ rating: 5 })]).hash).not.toBe(hash);
  });

  test.each([
    ['two cases with one id', [review(), review()], 'dev-01'],
    ['a quote that is not in the text', [withActing({ label: 'mixed', quote: 'dull' })], 'quote'],
    ['a mentioned aspect without a quote', [withActing({ label: 'mixed', quote: null })], 'quote'],
    [
      'a quote of a silent aspect',
      [withActing({ label: 'not_mentioned', quote: 'acting' })],
      'quote',
    ],
    ['a rating of 6', [review({ rating: 6 })], 'rating'],
    ['a missing label', [{ ...review(), expected: {} }], 'expected'],
    ['no case', [], 'eval'],
    ['no JSON', '[{', 'JSON'],
  ])('is refused with %s, and the message names the file', (_name, content, part) => {
    expect(() => load(content)).toThrow(file);
    expect(() => load(content)).toThrow(part === 'eval' ? file : part);
  });

  test('says that it does not exist yet', () => {
    expect(() => loadDataset(join(folder, 'test.json'))).toThrow('does not exist');
  });
});

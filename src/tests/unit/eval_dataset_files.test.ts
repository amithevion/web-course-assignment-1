import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadDataset } from '../../../eval/dataset';

const folder = join(process.cwd(), 'eval/dataset');

describe('the labelled reviews in eval/dataset', () => {
  test('holds the dev set', () => {
    expect(loadDataset(join(folder, 'dev.json')).cases).toHaveLength(20);
  });

  test('holds the test set, with enough spoilers and mismatches to score', () => {
    const { cases } = loadDataset(join(folder, 'test.json'));
    expect(cases).toHaveLength(40);
    expect(cases.filter(({ expected }) => expected.hasSpoiler).length).toBeGreaterThanOrEqual(10);
    expect(cases.filter(({ expected }) => expected.ratingMismatch).length).toBeGreaterThanOrEqual(
      10,
    );
  });

  test('shares no review between the dev set and the test set', () => {
    const [dev, held] = ['dev.json', 'test.json'].map((file) =>
      loadDataset(join(folder, file)).cases.map(({ text }) => text),
    );
    expect(dev!.filter((text) => held!.includes(text))).toEqual([]);
  });

  test.each(readdirSync(folder))('%s holds reviews that the API would accept', (file) => {
    for (const { id, text } of loadDataset(join(folder, file)).cases) {
      expect({ id, fits: text.length <= 2000 }).toEqual({ id, fits: true });
    }
  });
});

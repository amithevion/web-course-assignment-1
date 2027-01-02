import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadDataset } from '../../../eval/dataset';

const folder = join(process.cwd(), 'eval/dataset');

describe('the labelled reviews in eval/dataset', () => {
  test('holds the dev set', () => {
    expect(loadDataset(join(folder, 'dev.json')).cases).toHaveLength(20);
  });

  test.each(readdirSync(folder))('%s holds reviews that the API would accept', (file) => {
    for (const { id, text } of loadDataset(join(folder, file)).cases) {
      expect({ id, fits: text.length <= 2000 }).toEqual({ id, fits: true });
    }
  });
});

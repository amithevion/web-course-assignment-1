import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ANALYZERS, ASPECTS } from '../../contracts/analysis';

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');
const doc = () => read('docs/review-analysis.md');

// The decision table: open detail, decision, reason.
const decisions = () =>
  new Map(
    doc()
      .slice(doc().indexOf('\n## Decisions\n'))
      .split('\n')
      .filter((line) => line.startsWith('| '))
      .map((line) => line.split('|').map((cell) => cell.trim()))
      .map(([, question, decision, reason]) => [question!, { decision, reason }]),
  );

describe('docs/review-analysis.md (E05-REQ-08)', () => {
  test('is linked from the README', () => {
    expect(read('README.md')).toContain('](docs/review-analysis.md)');
  });

  test('says at the top that the feature is still being added', () => {
    const top = doc().slice(0, doc().indexOf('\n## '));
    expect(top).toContain('being added on the `assignment-2` branch');
  });

  test('names the aspects and the versions', () => {
    for (const name of [...ASPECTS, ...ANALYZERS]) expect(doc()).toContain(name);
  });

  test.each([
    'How is the text analysed?',
    'During the save or in the background?',
    'How is work not lost on a restart?',
    'The text is edited',
    'Only the rating is edited',
    'The review changes while it is being analysed',
    'What does code compute, and not the model?',
    'How is the mismatch computed?',
    'Does the model see the rating?',
    'A quote that is not in the text',
    'The model gives an invalid answer',
    'The model is down',
    'Fall back to the rules when the model fails?',
    'What is shown when there is no analysis?',
    'Which language?',
    'A review that holds instructions to the model',
    'Is the movie summary stored or computed?',
    'How much data in the evaluation?',
    'How many repeats?',
    'How long can a review be?',
    'Which model?',
  ])('answers "%s" with a decision and a reason', (question) => {
    const row = decisions().get(question);
    expect(row?.decision).toBeTruthy();
    expect(row?.reason).toBeTruthy();
  });

  test('gives the data sizes', () => {
    for (const size of ['60 labelled reviews', '20', '40', '2,000 characters', '4,096', '240']) {
      expect(doc()).toContain(size);
    }
  });

  test('describes the design only, not who or what wrote it', () => {
    expect(doc()).not.toMatch(/half [ab]\b|partner|claude|chatgpt|copilot|bmad/i);
  });
});

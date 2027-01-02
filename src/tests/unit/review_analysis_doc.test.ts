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

  test('says at the top what exists and that the rest is still being added', () => {
    const top = doc().slice(0, doc().indexOf('\n## '));
    expect(top).toContain('being added on the `assignment-2` branch');
    for (const part of [
      'types',
      'schemas',
      'settings',
      'mismatch rule',
      'Ollama client',
      '`llm-basic`',
      '`llm-improved`',
      'three examples',
      '`rules`, which needs no model',
      '`npm run eval`',
      '`npm run eval:reasons`',
      'its metric function `score` and its 20 dev and 40 test reviews',
      'a unit test',
      'call settings',
      'no results are committed yet',
      'tracing',
      '`POST /reviews/{id}/analysis`',
      'summary of the aspects',
      'planned',
    ]) {
      expect(top).toContain(part);
    }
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
    'Which temperature?',
    'How long may a model call take?',
    'Does the analyzer get the movie description?',
    'Where does the dataset come from?',
    'How is the production version chosen?',
    'How is a mismatch labelled?',
    'Can a test result change a prompt or a rule?',
    'What counts as a spoiler?',
    'What about a lukewarm opinion?',
    'Examples or explicit steps in the improved prompt?',
    'What blocks a regression?',
    'How is the evaluation run?',
    'What if an evaluation is interrupted?',
    'What do the result files hold?',
    'Why an own runner and not Promptfoo or DeepEval?',
    'What happens with mistakes found in production?',
    'How is the spoiler reason judged?',
  ])('answers "%s" with a decision and a reason', (question) => {
    const row = decisions().get(question);
    expect(row?.decision).toBeTruthy();
    expect(row?.reason).toBeTruthy();
  });

  test.each([
    ['How is the work queued?', 'database is the queue', '30 seconds', 'two server processes'],
    ['The review changes while it is being analysed', 'only if', 'still `pending`'],
    ['How is the mismatch computed?', 'stored rating', 'same database write'],
    ['A quote that is not in the text', 'Case', 'quotation marks', 'dashes', 'ellipsis'],
    ['A quote that is not in the text', 'geresh', 'punctuation', 'letter', 'inside a word'],
    ['The model gives an invalid answer', 'cut off', 'retry'],
    ['What happens when the version is changed?', 'within 30 seconds', 'version'],
    ['How long can a review be?', '8,192', '800', 'retry'],
    ['How long may a model call take?', '240 seconds', '16 GB', 'GPU', '47 to 61', '14 to 36'],
    ['Which model?', 'gemma3:4b', 'quick local checks', 'one model for all versions'],
    ['Which language?', 'reason', 'in English'],
    ['Is telling the plot an opinion about it?', 'No.', '`not_mentioned`', 'not in the prompts'],
    ['What changed after the first dev run?', 'Nothing in the end', 'labelling instructions'],
    ['What changed after the first dev run?', 'taken back if', '5 points', 'plot opinion'],
    [
      'What changed after the first dev run?',
      '80.8 to 75.3',
      '65.5 to 68.2',
      'taken back',
      'frozen',
    ],
    [
      'What about a lukewarm opinion?',
      'On an aspect it is `mixed`',
      '`neutral` when the text is indifferent',
    ],
    ['Where does the dataset come from?', 'dev set', 'changed three labels', 'test set'],
    ['How does the version without a model work?', 'clause', 'negation', 'Phrases', 'English'],
    ['How does the version without a model work?', 'baseline', 'general knowledge', 'dev reviews'],
    ['Which temperature?', '0', 'same'],
    ['How many repeats?', 'temperature 0', 'stability', '240'],
    [
      'How much data in the evaluation?',
      'at least 10 spoilers and 10 mismatches',
      'positive cases',
    ],
    ['Does the analyzer get the movie description?', 'No', 'premise', 'spoiler'],
    ['Where does the dataset come from?', 'AI assistant', 'empty form', 'both partners', 'Limit'],
    ['How is the production version chosen?', 'macro-F1', '95%', '120 seconds', '5 points'],
    ['How is the production version chosen?', 'background', 'before any evaluation run'],
    ['How is a mismatch labelled?', 'person', 'rule'],
    ['Can a test result change a prompt or a rule?', 'No', 'test result'],
    ['What counts as a spoiler?', 'after the setup', 'premise', 'not needed and not enough'],
    [
      'Examples or explicit steps in the improved prompt?',
      'Three examples',
      'never both',
      'neither',
    ],
    [
      'Examples or explicit steps in the improved prompt?',
      'both versions',
      'quote before the label',
      'reason before the spoiler verdict',
      'step-by-step',
      'JSON',
    ],
    [
      'What blocks a regression?',
      'before the first test run',
      'dev set',
      'npm run eval',
      'CI has no',
    ],
    ['How is the evaluation run?', '--dataset', '--limit', 'warm-up', 'three runs in a row'],
    ['How is the evaluation run?', 'thresholds.json', 'skipped with `--limit`'],
    ['What if an evaluation is interrupted?', 'text', 'prompt version', 'model', 'digest'],
    ['What if an evaluation is interrupted?', 'unavailable', 'rules', 'call settings', 'label'],
    ['What if an evaluation is interrupted?', 'quote check', 'delete', '.runs.jsonl'],
    ['What if an evaluation is interrupted?', 'only the code checks', 'a spoiler needs a reason'],
    ['How is the evaluation run?', 'fixed short sentence', 'unavailable before'],
    ['How is the evaluation run?', 'without a threshold', 'reported as it is'],
    ['What do the result files hold?', '-only-', 'LLM_TIMEOUT_MS'],
    ['What do the result files hold?', 'eval/results/test.json', 'Hebrew', 'digest', 'committed'],
    ['What do the result files hold?', 'No user names', 'not committed'],
    ['Which temperature?', 'Class used 0.2', 'extraction', 'repeat', 'top_p'],
    ['Why an own runner and not Promptfoo or DeepEval?', 'ReviewAnalyzer', 'production'],
    ['Why an own runner and not Promptfoo or DeepEval?', 'without a model'],
    ['Why an own runner and not Promptfoo or DeepEval?', 'dependency', 'LLM judge', 'many prompts'],
    [
      'Why an own runner and not Promptfoo or DeepEval?',
      'lecture 4, slide 14',
      'lecture 6, slide 50',
    ],
    ['Which tools from class check the system?', 'Jest', 'supertest', 'mock', 'Zod', 'CI'],
    ['Which tools from class check the system?', 'DeepEval', 'judge', 'calibration', 'planned'],
    ['Why an own runner and not Promptfoo or DeepEval?', 'labelled fields', 'spoiler reason'],
    ['How is quality measured?', 'only the spoiler reason', 'judge'],
    ['How is the spoiler reason judged?', 'only free text', 'GEval', 'DeepEval', 'gemma3:4b'],
    ['How is the spoiler reason judged?', 'another family', 'pass or fail', 'reason before'],
    ['How is the spoiler reason judged?', 'stated in the review', 'person', 'without seeing'],
    ['How is the spoiler reason judged?', 'too strict', 'too lenient', 'never changes'],
    ['How is the spoiler reason judged?', 'calibration is planned', 'not done yet'],
    ['How is the spoiler reason judged?', 'names no plot detail', 'three calls in a row'],
    ['How is the spoiler reason judged?', 'every reason', 'would give the verdicts away'],
    ['How is the spoiler reason judged?', 'Limit', '4B', 'lecture 4, slides 9 to 11'],
    ['How is the spoiler reason judged?', 'telemetry', 'Ollama'],
    ['Which tools from class check the system?', 'dataset in Git', 'repeated runs'],
    ['How is quality measured?', 'embeddings', 'fixed values', 'exact copies'],
    ['How is quality measured?', 'faithfulness', 'quotes found in the text', '`score` computes'],
    ['How is quality measured?', 'failed run counts as wrong', 'opposite of the label'],
    ['How is quality measured?', 'accuracy and coverage', 'F1 of the aspects'],
    ['How is quality measured?', 'relevance', 'share of valid answers'],
    ['How is quality measured?', 'cost', 'latency and tokens', 'runner saves'],
    [
      'What blocks a regression?',
      'eval/thresholds.json',
      'Jest test',
      'up to 6 points under',
      'model versions',
    ],
    ['What blocks a regression?', 'unit test', 'prompt version', 'default model'],
    ['What blocks a regression?', 'call settings', 'token limit', 'retry text'],
    ['What blocks a regression?', 'does not see', 'by hand'],
    ['What do the result files hold?', 'prompt version', 'call settings'],
    ['What happens with mistakes found in production?', 'version', 'time', 'tokens'],
    ['How is work not lost on a restart?', '`pending`', 'model was down'],
    ['What happens when the version is changed?', 'failed', 'npm run reanalyze'],
    ['What happens with mistakes found in production?', 'attempts', 'error', 'labelled case'],
    ['What happens with mistakes found in production?', 'dev set', 'never to the test set'],
    ['What happens with mistakes found in production?', 'small sample', 'from time to time'],
    [
      'How can one see what an analysis did?',
      'OpenTelemetry',
      'Langfuse',
      'one trace per analysis',
    ],
    ['How can one see what an analysis did?', 'child span per model call', 'off', 'keys'],
    [
      'How can one see what an analysis did?',
      'Langfuse Cloud',
      'self-hosted',
      '7 services',
      '16 GB',
    ],
    ['How can one see what an analysis did?', 'plain OpenTelemetry SDK', '`@langfuse/otel`'],
    ['How can one see what an analysis did?', 'model', 'prompt version', 'tokens', 'attempts'],
    ['How can one see what an analysis did?', 'rejected quotes', 'error code'],
    ['How can one see what an analysis did?', 'never', 'review text', 'leaves the computer'],
    ['What happens with mistakes found in production?', 'trace', 'server also logs'],
    ['What differs between the two model versions?', 'role', 'task', 'source'],
    ['What differs between the two model versions?', 'review as data', 'output rules'],
  ])('says under "%s" what was decided', (question, ...parts) => {
    const row = decisions().get(question);
    for (const part of parts) expect(`${row?.decision} ${row?.reason}`).toContain(part);
  });

  test('does not give resuming as a reason for an own runner: other tools may resume too', () => {
    const row = decisions().get('Why an own runner and not Promptfoo or DeepEval?');
    expect(row?.reason).toMatch(/^It measures the same `ReviewAnalyzer`/);
    expect(row?.reason).not.toMatch(/resum/i);
  });

  test('no longer says that no model judges and that no library is used', () => {
    expect(doc()).not.toContain('no model as a judge');
    expect(doc()).not.toContain('there is no extra dependency');
  });

  test('does not claim a calibration that no one has done', () => {
    expect(doc()).not.toContain('calibrated against');
    expect(doc().slice(0, doc().indexOf('\n## '))).toContain('calibration');
  });

  test('says how a fourth version is added', () => {
    expect(doc()).toContain('one line in `src/analyzers/index.ts`');
  });

  test('asks the model for a reason of one sentence, and does not promise one', () => {
    expect(doc()).toContain('asked to keep to one sentence');
    expect(doc()).not.toContain('with a one-sentence reason');
  });

  test('gives the data sizes', () => {
    for (const size of ['60 labelled reviews', '20', '40', '2,000 characters', '8,192', '240']) {
      expect(doc()).toContain(size);
    }
  });

  test('describes the design, not how the work was split', () => {
    expect(doc()).not.toMatch(/half [ab]\b|bmad/i);
  });
});

describe('the README on tracing', () => {
  test.each([
    '## Trace the analyses',
    'LANGFUSE_PUBLIC_KEY',
    'LANGFUSE_SECRET_KEY',
    'LANGFUSE_BASE_URL',
    'https://cloud.langfuse.com',
    'never the text of a review',
  ])('says %s', (part) => {
    expect(read('README.md')).toContain(part);
  });
});

describe('the README on the analysis in the server', () => {
  test.each(['in the background', '`pending`', 'npm run reanalyze', 'within 30 seconds'])(
    'says %s',
    (part) => {
      expect(read('README.md')).toContain(part);
      expect(read('README.md')).not.toContain('does not analyse reviews yet');
    },
  );
});

describe('the README on the evaluation', () => {
  test.each([
    'npm run eval -- --dataset dev',
    'npm run eval -- --dataset test',
    '--limit',
    'gemma3:4b',
    '$env:OLLAMA_MODEL',
    'npm run eval "--"',
    'same command again',
    'eval/results/',
    'If the `--` gets lost',
    'quote check',
    '-only-',
  ])('says %s', (part) => {
    expect(read('README.md')).toContain(part);
  });
});

describe('the README on the judge', () => {
  test.each([
    'npm run eval:reasons -- --dataset dev',
    'ollama pull gemma3:4b',
    'JUDGE_MODEL',
    'dev.reasons.json',
    'dev.judge.json',
    'supported',
  ])('says %s', (part) => {
    expect(read('README.md')).toContain(part);
  });
});

describe('the project structure in the README', () => {
  const tree = () => read('README.md').split('## Project structure')[1]!.split('```')[1]!;

  test('names the evaluation folder and both scripts', () => {
    expect(tree()).toMatch(/^eval\/ /m);
    expect(tree()).toMatch(/^scripts\/ .*seed.*re-analysis/m);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BinaryScore, VersionMetrics } from '../../../eval/types';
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

  test('names the aspects and the versions', () => {
    for (const name of [...ASPECTS, ...ANALYZERS]) expect(doc()).toContain(name);
  });

  test('answers every open detail with a decision and a reason', () => {
    const rows = [...decisions().values()];
    expect(rows.length).toBeGreaterThan(25);
    for (const { decision, reason } of rows) {
      expect(decision).toBeTruthy();
      expect(reason).toBeTruthy();
    }
  });

  // The details that the assignment names as open, and the rules that the comparison rests on.
  test.each([
    ['How is the text analysed?', 'One model call', 'No embeddings'],
    ['Which fields does code compute, and not the model?', 'mismatch', 'quote', 'counts'],
    ['How is the mismatch computed?', '4 or 5', '1 or 2', 'not shown the rating'],
    ['What counts as a spoiler?', 'after the setup', 'premise'],
    ['What about a lukewarm opinion?', 'On an aspect it is `mixed`', '`neutral`'],
    ['A quote that is not in the text', '`not_mentioned`', 'counted'],
    [
      'What differs between the two model versions?',
      'three examples',
      'None is from the evaluation',
    ],
    ['During the save or in the background?', 'In the background', '`analysis.status: "pending"`'],
    ['How is the work queued?', 'MongoDB is the queue', '30 seconds'],
    ['The text is edited', 'old result is removed'],
    ['Only the rating is edited', 'No model call'],
    ['The model gives an invalid answer', 'One retry', '`error: "invalid_output"`'],
    ['The model is down', '`error: "unavailable"`', 'retry'],
    ['What is shown when there is no analysis?', '`pending` or `failed`', 'finished analyses only'],
    ['What happens when the version is changed?', 'npm run reanalyze'],
    ['How can one see what an analysis did?', 'OpenTelemetry', 'never the review text'],
    ['Which model?', '`llama3.1:8b`', 'Ollama', 'can be replaced'],
    ['How long can a review be?', '2,000 characters', '8,192'],
    ['How long may a model call take?', '240 seconds'],
    ['Which tools from class check the system?', 'Jest', 'supertest', 'mock', 'DeepEval'],
    ['How much data in the evaluation?', '60 labelled reviews', '20 dev', '40 test'],
    ['Where does the dataset come from?', 'AI assistant', 'two partners', 'empty form'],
    ['How is quality measured?', 'macro-F1', 'failed run counts as wrong'],
    ['How is the spoiler reason judged?', 'never changes which version wins', 'not done yet'],
    ['How is the production version chosen?', 'macro-F1', '95%', '120 seconds', '5 points'],
    ['Can a test result change a prompt or a rule?', 'No', 'disclosed'],
    ['What blocks a regression?', 'eval/thresholds.json', 'up to 6 points under', 'CI'],
    ['What happens with mistakes found in production?', 'dev set', 'never to the test set'],
  ])('says under "%s" what was decided', (question, ...parts) => {
    const row = decisions().get(question);
    for (const part of parts) expect(`${row?.decision} ${row?.reason}`).toContain(part);
  });

  test('does not claim a calibration that no one has done', () => {
    expect(doc()).not.toContain('calibrated against');
  });

  test('says how a fourth version is added', () => {
    expect(doc()).toContain('one line in `src/analyzers/index.ts`');
  });

  test('asks the model for a reason of one sentence, and does not promise one', () => {
    expect(doc()).toContain('asked to keep to one sentence');
    expect(doc()).not.toContain('with a one-sentence reason');
  });

  test('describes the design, not how the work was split', () => {
    expect(doc()).not.toMatch(/half [ab]\b|bmad/i);
  });
});

describe('docs/comparison-report.md', () => {
  const report = () => read('docs/comparison-report.md');

  test('is linked from the README and from the decisions', () => {
    expect(read('README.md')).toContain('](docs/comparison-report.md)');
    expect(doc()).toContain('](comparison-report.md)');
  });

  test('has the three parts that the assignment asks for, and every version', () => {
    for (const part of ['## 1. תוצאות', '## 2. ניתוח כשלים', '## 3. החלטה', ...ANALYZERS]) {
      expect(report()).toContain(part);
    }
  });

  test('gives the numbers of the committed test results, in the order of the versions', () => {
    const { versions } = JSON.parse(read('eval/results/test.json')) as {
      versions: Record<string, { metrics: VersionMetrics; range: Record<string, number[]> }>;
    };
    const percent = (share: number) => (share * 100).toFixed(1);
    const all = ({ precision, recall, f1 }: BinaryScore) =>
      [precision, recall, f1].map(percent).join(' / ');
    const seconds = (ms: number) => (ms / 1000).toFixed(1);
    const rows: [string, (version: (typeof versions)[string]) => string][] = [
      ['המדד הראשי', ({ metrics }) => percent(metrics.aspectMacroF1)],
      ['טווח ה', ({ range }) => range.aspectMacroF1!.map(percent).join(' עד ')],
      ['היבטים: דיוק', ({ metrics }) => percent(metrics.aspectAccuracy)],
      ['סנטימנט כללי', ({ metrics }) => percent(metrics.sentimentAccuracy)],
      ['ספוילר:', ({ metrics }) => all(metrics.spoiler)],
      ['אי התאמה:', ({ metrics }) => all(metrics.mismatch)],
      ['ציטוטים שנמצאו', ({ metrics }) => percent(metrics.quotesFound)],
      ['חפיפת הציטוט', ({ metrics }) => percent(metrics.quoteOverlap)],
      [
        'תשובה תקינה',
        ({ metrics }) => `${percent(metrics.validFirstTry)} / ${percent(metrics.validAfterRetry)}`,
      ],
      [
        'זמן לביקורת',
        ({ metrics }) => `${seconds(metrics.latencyMedianMs)} / ${seconds(metrics.latencyP95Ms)}`,
      ],
      [
        'טוקנים לביקורת',
        ({ metrics }) =>
          `${metrics.promptTokensPerReview.toFixed(0)} / ${metrics.outputTokensPerReview.toFixed(0)}`,
      ],
      ['ביקורות עם אותה תשובה', ({ metrics }) => percent(metrics.stableCases)],
    ];
    const table = report().split('## 1. תוצאות')[1]!.split('## 2.')[0]!.split('\n');
    for (const [name, value] of rows) {
      const row = table.find((line) => line.startsWith('|') && line.includes(name));
      const cells = row!.split('|').map((cell) => cell.replaceAll('*', '').trim());
      expect([name, ...cells.slice(2, 5)]).toEqual([
        name,
        ...ANALYZERS.map((version) => value(versions[version]!)),
      ]);
    }
  });

  test('says that the server was checked with Langfuse, after the evaluation', () => {
    for (const part of ['אחרי ההערכה', 'ארבע ביקורות', 'Langfuse'])
      expect(report()).toContain(part);
  });

  test('has no part left open', () => {
    expect(report()).not.toContain('⏳');
  });

  test('keeps the two dev rounds on record', () => {
    for (const score of ['65.5', '68.2', '80.8', '75.3']) expect(report()).toContain(score);
  });
});

describe('the README on the versions', () => {
  test.each([...ANALYZERS, 'ollama pull llama3.1:8b', 'https://ollama.com/download'])(
    'says %s',
    (part) => {
      const section = read('README.md').split('## Analyse the reviews')[1]!.split('\n## ')[0]!;
      expect(section).toContain(part);
    },
  );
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

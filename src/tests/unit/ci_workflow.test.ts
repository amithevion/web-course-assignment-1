import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workflow = readFileSync(join(process.cwd(), '.github/workflows/ci.yml'), 'utf8');

describe('CI on the integration branch (E05-REQ-07)', () => {
  test('runs on a push to main and to assignment-2, and on every pull request', () => {
    expect(workflow).toMatch(
      /^on:\n {2}push:\n {4}branches: \[main, assignment-2\]\n {2}pull_request:\n\n/m,
    );
  });

  test('has one job with the same checks for both branches', () => {
    expect([...workflow.matchAll(/^ {6}- run: (.+)$/gm)].map((match) => match[1])).toEqual([
      'npm ci',
      'npm run lint',
      'npm run format:check',
      'npm run typecheck',
      'npm test',
    ]);
    expect(workflow).not.toContain('github.ref');
  });
});

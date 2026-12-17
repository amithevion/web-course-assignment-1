import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The docs module reads only `openApiRegistry` and the built app (story 1.4, Notes): no Mongo,
// no database module, no feature module.

const docsDir = join(process.cwd(), 'src', 'docs');
const files = readdirSync(docsDir).filter((name) => name.endsWith('.ts'));

describe('src/docs layering', () => {
  it('finds the docs files', () => {
    expect(files).toEqual(expect.arrayContaining(['docs.routes.ts', 'route-parity.ts']));
  });

  it.each(files)('%s imports no Mongo, database or feature module', (name) => {
    const imports = [
      ...readFileSync(join(docsDir, name), 'utf8').matchAll(/from\s+'([^']+)'/g),
    ].map((match) => match[1]!);
    const forbidden = imports.filter((path) => /mongoose|mongodb|\/db\/|\/modules\//.test(path));
    expect(forbidden).toEqual([]);
  });
});

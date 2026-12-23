import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const srcDir = join(process.cwd(), 'src');
const files = [
  ...readdirSync(join(srcDir, 'docs'))
    .filter((name) => name.endsWith('.ts'))
    .map((name) => join('docs', name)),
  join('routes', 'docs_route.ts'),
];

describe('src/docs layering', () => {
  test('finds the docs files', () => {
    expect(files).toEqual(
      expect.arrayContaining([join('routes', 'docs_route.ts'), join('docs', 'route-parity.ts')]),
    );
  });

  test.each(files)('%s imports no Mongo, database or feature module', (name) => {
    const imports = [...readFileSync(join(srcDir, name), 'utf8').matchAll(/from\s+'([^']+)'/g)].map(
      (match) => match[1]!,
    );
    const forbidden = imports.filter((path) =>
      /mongoose|mongodb|\/db\/|\/(models|controllers|services)\//.test(path),
    );
    expect(forbidden).toEqual([]);
  });
});

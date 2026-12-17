import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const modulesDir = join(process.cwd(), 'src', 'modules');

function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]!);
}

describe('AD-1 layering: routes never import services, repositories or models', () => {
  const routeFiles = readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((dir) =>
      readdirSync(join(modulesDir, dir.name))
        .filter((name) => name.endsWith('.routes.ts'))
        .map((name) => join(modulesDir, dir.name, name)),
    );

  it('finds the route files', () => {
    expect(routeFiles.length).toBeGreaterThan(0);
  });

  it.each(routeFiles)('%s', (file) => {
    const forbidden = importsOf(file).filter((path) =>
      /\.(service|repository|model)\.js$|\/config\/env\.js$/.test(path),
    );
    expect(forbidden).toEqual([]);
  });
});

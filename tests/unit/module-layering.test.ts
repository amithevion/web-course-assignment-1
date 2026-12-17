import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const modulesDir = join(process.cwd(), 'src', 'modules');

function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]!);
}

function routeFiles(): string[] {
  return readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((dir) =>
      readdirSync(join(modulesDir, dir.name))
        .filter((name) => name.endsWith('.routes.ts'))
        .map((name) => join(modulesDir, dir.name, name)),
    );
}

describe('AD-1 layering: routes never import services, repositories or models', () => {
  it('finds the route files', () => {
    expect(routeFiles().length).toBeGreaterThan(0);
  });

  it.each(routeFiles())('%s', (file) => {
    const forbidden = importsOf(file).filter((path) =>
      /\.(service|repository|model)\.js$|\/config\/env\.js$/.test(path),
    );
    expect(forbidden).toEqual([]);
  });
});

describe('AD-1 layering: routes import only the module controller (index.ts), schemas and messages', () => {
  // Message constants are plain strings, so routes may import them too.
  const allowedRelative = /^\.\/(index|[\w-]+\.schemas|[\w-]+\.messages)\.js$/;
  const allowedShared = /^\.\.\/\.\.\/(common|contracts)\//;

  it.each(routeFiles())('%s', (file) => {
    const unexpected = importsOf(file).filter(
      (path) => path.startsWith('.') && !allowedRelative.test(path) && !allowedShared.test(path),
    );
    expect(unexpected).toEqual([]);
  });
});

describe('AD-1 layering: composition roots', () => {
  const roots = readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((dir) => join(modulesDir, dir.name, 'index.ts'))
    .filter((file) => existsSync(file));

  it('finds the composition roots', () => {
    expect(roots.length).toBeGreaterThanOrEqual(2);
  });

  it.each(roots)('%s does not import a route file', (file) => {
    expect(importsOf(file).filter((path) => path.endsWith('.routes.js'))).toEqual([]);
  });

  it('builds the user service only once, in the users module', () => {
    const builders = roots.filter((file) => /createUserService\(/.test(readFileSync(file, 'utf8')));
    expect(builders).toEqual([join(modulesDir, 'users', 'index.ts')]);
  });
});

describe('no import cycles inside src/', () => {
  const srcDir = join(process.cwd(), 'src');

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return entry.name.endsWith('.ts') ? [full] : [];
    });
  }

  it('has no cycle between runtime imports', () => {
    const graph = new Map<string, string[]>();
    for (const file of sourceFiles(srcDir)) {
      const source = readFileSync(file, 'utf8');
      const deps = [
        ...source.matchAll(/^(?:import|export)\s(?!type\s)[^;]*?from\s+'(\.[^']+)'/gms),
      ].map((match) => resolve(dirname(file), match[1]!.replace(/\.js$/, '.ts')));
      graph.set(file, deps);
    }
    const state = new Map<string, 'visiting' | 'done'>();
    const cycles: string[] = [];
    const visit = (file: string, trail: string[]): void => {
      if (state.get(file) === 'done') return;
      if (state.get(file) === 'visiting') {
        cycles.push([...trail, file].map((path) => relative(srcDir, path)).join(' -> '));
        return;
      }
      state.set(file, 'visiting');
      for (const dep of graph.get(file) ?? []) visit(dep, [...trail, file]);
      state.set(file, 'done');
    };
    for (const file of graph.keys()) visit(file, []);
    expect(cycles).toEqual([]);
  });
});

describe('AD-1 layering: register-ports.ts', () => {
  const file = join(modulesDir, 'register-ports.ts');

  it('imports only composition roots (index.js) and the contract registry', () => {
    const unexpected = importsOf(file).filter(
      (path) => !/^\.\/[\w-]+\/index\.js$/.test(path) && path !== '../contracts/registry.js',
    );
    expect(unexpected).toEqual([]);
  });

  it('is called first in createApp()', () => {
    const app = readFileSync(join(process.cwd(), 'src', 'app.ts'), 'utf8');
    const body = app.slice(app.indexOf('export function createApp'));
    expect(body.indexOf('registerHalfAPorts()')).toBeGreaterThan(-1);
    expect(body.indexOf('registerHalfAPorts()')).toBeLessThan(body.indexOf('express()'));
  });
});

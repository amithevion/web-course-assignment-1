import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { BaseController } from '../../controllers/base_controller';
import reviewController from '../../controllers/review_controller';
import userController from '../../controllers/user_controller';

// E01-REQ-25, E01-REQ-26 and AD-1 in the lecture layout: routes -> controllers -> models, with
// shared logic in services and common (the middleware), and the contract folders next to them.

const srcDir = join(process.cwd(), 'src');

function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/(?:from|import)\s+'([^']+)'/g)].map((match) => match[1]!);
}

function filesIn(dir: string): string[] {
  const folder = join(srcDir, dir);
  return readdirSync(folder)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => join(folder, name));
}

/** The `src/` folder an import points at, e.g. `controllers`; null for a package import. */
function folderOf(file: string, path: string): string | null {
  if (!path.startsWith('.')) return null;
  return relative(srcDir, resolve(dirname(file), path)).split(/[\\/]/)[0] ?? null;
}

describe('E01-REQ-25: the lecture layout', () => {
  test.each(['app.ts', 'server.ts', 'routes', 'controllers', 'models', 'common'])(
    'src/%s exists',
    (name) => {
      expect(existsSync(join(srcDir, name))).toBe(true);
    },
  );

  test('src/modules is gone', () => {
    expect(existsSync(join(srcDir, 'modules'))).toBe(false);
  });

  test('keeps the contract, docs and test folders', () => {
    for (const name of ['contracts', 'docs', 'tests', 'services', 'schemas', 'common']) {
      expect(existsSync(join(srcDir, name))).toBe(true);
    }
  });

  test('has no repositories folder or file', () => {
    const all = readdirSync(srcDir, { recursive: true, encoding: 'utf8' });
    expect(all.filter((path) => /repositor/i.test(path))).toEqual([]);
  });

  test('names every route file <resource>_route.ts (and the index router index.ts)', () => {
    expect(
      filesIn('routes')
        .map((file) => file.slice(file.lastIndexOf('/') + 1))
        .sort(),
    ).toEqual([
      'auth_route.ts',
      'docs_route.ts',
      'health_route.ts',
      'index.ts',
      'movie_route.ts',
      'review_route.ts',
      'user_route.ts',
    ]);
  });
});

describe('E01-REQ-26: the base controller', () => {
  test('is a generic class that holds the model', () => {
    const source = readFileSync(join(srcDir, 'controllers', 'base_controller.ts'), 'utf8');
    expect(source).toMatch(/export class BaseController<T>/);
    expect(source).toMatch(/^ {2}model: Model<T>;$/m);
    expect(source).toMatch(/constructor\(model: Model<T>\)/);
  });

  test('is extended by the users and reviews controllers', () => {
    expect(reviewController).toBeInstanceOf(BaseController);
    expect(userController).toBeInstanceOf(BaseController);
  });
});

describe('AD-1 layering: routes import only controllers, common, contracts and schemas', () => {
  const allowed = new Set(['controllers', 'common', 'contracts', 'schemas']);
  // The Swagger UI router is the one route file that also reads the docs module (story 1.4).
  const extra: Record<string, string[]> = { 'docs_route.ts': ['docs'] };

  test('finds the route files', () => {
    expect(filesIn('routes').length).toBeGreaterThan(0);
  });

  // Story 1.5 review follow-up 4: the requirement text, the README and this test list the same
  // folders, so a reader of the story is not told routes may import fewer than they do.
  test('is the list that the story 1.5 requirement and the README give', () => {
    const story = readFileSync(
      join(
        process.cwd(),
        '_bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-code-follows-the-lectures.md',
      ),
      'utf8',
    );
    const requirement = story.split('\n').find((line) => line.startsWith('- **Layering test:**'))!;
    const readme = readFileSync(join(process.cwd(), 'README.md'), 'utf8');
    const readmeRule = readme.split('\n').find((line) => line.startsWith('- **Routes**'))!;
    for (const folder of allowed) {
      expect(requirement).toMatch(new RegExp(`\\b${folder}\\b`));
      expect(readmeRule).toMatch(new RegExp(`\\b${folder}\\b`));
    }
  });

  test.each(filesIn('routes'))('%s', (file) => {
    const name = file.slice(file.lastIndexOf('/') + 1);
    const unexpected = importsOf(file).filter((path) => {
      const folder = folderOf(file, path);
      return (
        folder !== null &&
        folder !== 'routes' &&
        !allowed.has(folder) &&
        !extra[name]?.includes(folder)
      );
    });
    expect(unexpected).toEqual([]);
  });

  test.each(filesIn('routes'))(
    '%s never imports a model, service, repository or the config',
    (file) => {
      const forbidden = importsOf(file).filter((path) =>
        /\/(models|services|config|db)\/|_service$|_model$/.test(path),
      );
      expect(forbidden).toEqual([]);
    },
  );
});

describe('AD-1 layering: nothing below the routes imports a route file', () => {
  const lower = ['controllers', 'models', 'services', 'schemas', 'common', 'contracts'];

  test.each(lower)('src/%s does not import src/routes', (dir) => {
    const offenders = filesIn(dir).filter((file) =>
      importsOf(file).some((path) => folderOf(file, path) === 'routes'),
    );
    expect(offenders).toEqual([]);
  });

  test.each(['models', 'schemas', 'contracts'])('src/%s does not import controllers', (dir) => {
    const offenders = filesIn(dir).filter((file) =>
      importsOf(file).some((path) => folderOf(file, path) === 'controllers'),
    );
    expect(offenders).toEqual([]);
  });
});

describe('no import cycles inside src/', () => {
  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return entry.name.endsWith('.ts') ? [full] : [];
    });
  }

  test('has no cycle between runtime imports', () => {
    const graph = new Map<string, string[]>();
    for (const file of sourceFiles(srcDir)) {
      const source = readFileSync(file, 'utf8');
      const deps = [
        ...source.matchAll(/^(?:import|export)\s(?!type\s)[^;]*?from\s+'(\.[^']+)'/gm),
      ].map((match) => {
        const target = resolve(dirname(file), match[1]!);
        return existsSync(`${target}.ts`) ? `${target}.ts` : join(target, 'index.ts');
      });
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

describe('AD-1 layering: register_ports.ts', () => {
  const file = join(srcDir, 'services', 'register_ports.ts');

  test('imports only the review service and the contract registry', () => {
    const unexpected = importsOf(file).filter(
      (path) => path !== './review_service' && path !== '../contracts/registry',
    );
    expect(unexpected).toEqual([]);
  });

  test('is called in the app promise once MongoDB is connected, before the app is built', () => {
    const app = readFileSync(join(srcDir, 'app.ts'), 'utf8');
    const body = app.slice(app.indexOf('new Promise<Express>'));
    expect(body.indexOf('registerHalfAPorts()')).toBeGreaterThan(-1);
    expect(body.indexOf('registerHalfAPorts()')).toBeGreaterThan(body.indexOf('.connect('));
    expect(body.indexOf('registerHalfAPorts()')).toBeLessThan(body.indexOf('express()'));
    expect(app).toContain('export = promise;');
  });
});

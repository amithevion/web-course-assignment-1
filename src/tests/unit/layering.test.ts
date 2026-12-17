import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { BaseController } from '../../controllers/base_controller';
import { reviewsController } from '../../controllers/reviews_controller';
import { usersController } from '../../controllers/users_controller';

// E01-REQ-25, E01-REQ-26 and AD-1 in the lecture layout: routes -> controllers -> models, with
// shared logic in services and middleware, and the contract folders next to them.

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
  it.each(['app.ts', 'server.ts', 'routes', 'controllers', 'models', 'middleware'])(
    'src/%s exists',
    (name) => {
      expect(existsSync(join(srcDir, name))).toBe(true);
    },
  );

  it('src/modules is gone', () => {
    expect(existsSync(join(srcDir, 'modules'))).toBe(false);
  });

  it('keeps the contract, docs and test folders', () => {
    for (const name of ['contracts', 'docs', 'tests', 'services', 'schemas', 'common']) {
      expect(existsSync(join(srcDir, name))).toBe(true);
    }
  });

  it('has no repositories folder or file', () => {
    const all = readdirSync(srcDir, { recursive: true, encoding: 'utf8' });
    expect(all.filter((path) => /repositor/i.test(path))).toEqual([]);
  });

  it('names every route file <resource>_routes.ts', () => {
    expect(
      filesIn('routes')
        .map((file) => file.slice(file.lastIndexOf('/') + 1))
        .sort(),
    ).toEqual([
      'admin_routes.ts',
      'auth_routes.ts',
      'docs_routes.ts',
      'health_routes.ts',
      'movies_routes.ts',
      'reviews_routes.ts',
      'users_routes.ts',
    ]);
  });
});

describe('E01-REQ-26: the base controller', () => {
  it('is a generic class that holds the model', () => {
    const source = readFileSync(join(srcDir, 'controllers', 'base_controller.ts'), 'utf8');
    expect(source).toMatch(/export class BaseController<T>/);
    expect(source).toMatch(/protected readonly model: Model<T>/);
  });

  it('is extended by the users and reviews controllers', () => {
    expect(reviewsController).toBeInstanceOf(BaseController);
    expect(usersController).toBeInstanceOf(BaseController);
  });
});

describe('AD-1 layering: routes import only controllers, middleware, common, contracts and schemas', () => {
  const allowed = new Set(['controllers', 'middleware', 'common', 'contracts', 'schemas']);
  // The Swagger UI router is the one route file that also reads the docs module (story 1.4).
  const extra: Record<string, string[]> = { 'docs_routes.ts': ['docs'] };

  it('finds the route files', () => {
    expect(filesIn('routes').length).toBeGreaterThan(0);
  });

  // Story 1.5 review follow-up 4: the requirement text, the README and this test list the same
  // folders, so a reader of the story is not told routes may import fewer than they do.
  it('is the list that the story 1.5 requirement and the README give', () => {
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

  it.each(filesIn('routes'))('%s', (file) => {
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

  it.each(filesIn('routes'))(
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
  const lower = [
    'controllers',
    'middleware',
    'models',
    'services',
    'schemas',
    'common',
    'contracts',
  ];

  it.each(lower)('src/%s does not import src/routes', (dir) => {
    const offenders = filesIn(dir).filter((file) =>
      importsOf(file).some((path) => folderOf(file, path) === 'routes'),
    );
    expect(offenders).toEqual([]);
  });

  it.each(['models', 'schemas', 'contracts'])(
    'src/%s does not import controllers or middleware',
    (dir) => {
      const offenders = filesIn(dir).filter((file) =>
        importsOf(file).some((path) =>
          ['controllers', 'middleware'].includes(folderOf(file, path)!),
        ),
      );
      expect(offenders).toEqual([]);
    },
  );
});

describe('no import cycles inside src/', () => {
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

  it('imports only the review service and the contract registry', () => {
    const unexpected = importsOf(file).filter(
      (path) => path !== './review_service' && path !== '../contracts/registry',
    );
    expect(unexpected).toEqual([]);
  });

  it('is called first in createApp(), which initApp() calls after connecting', () => {
    const app = readFileSync(join(srcDir, 'app.ts'), 'utf8');
    const body = app.slice(app.indexOf('export function createApp'));
    expect(body.indexOf('registerHalfAPorts()')).toBeGreaterThan(-1);
    expect(body.indexOf('registerHalfAPorts()')).toBeLessThan(body.indexOf('express()'));
    expect(app).toMatch(/export async function initApp\(\): Promise<Express>/);
  });
});

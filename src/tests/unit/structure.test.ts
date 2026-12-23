import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Story 1.9 (E01-REQ-65 to E01-REQ-90): the names and shapes of the lecture decks, read from the
// source files. The behavior behind them is covered by the integration and API tests.

const root = process.cwd();
const src = join(root, 'src');
const read = (path: string) => readFileSync(join(src, path), 'utf8');
const sourceFiles = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
  (file) => file.endsWith('.ts') && !file.startsWith('tests'),
);

describe('models (E01-REQ-65, E01-REQ-66, E01-REQ-67)', () => {
  test.each([
    ['review_model.ts', 'IReview', 'Review'],
    ['user_model.ts', 'IUser', 'User'],
    ['movie_model.ts', 'IMovie', 'Movie'],
  ])('%s names %s, default-exports %s and keeps its schema private', (file, iface, model) => {
    const source = read(`models/${file}`);
    expect(source).toContain(`export interface ${iface} `);
    expect(source).toContain(`const ${model} = mongoose.model<${iface}>('${model}'`);
    expect(source).toMatch(new RegExp(`export default ${model};`));
    expect(source).toContain('new mongoose.Schema<');
    expect(source).not.toMatch(/export const \w+Schema/);
    expect(source).not.toMatch(/mongoose\.models\./);
  });

  test('exports nothing but the interface, the default model and the movie constant', () => {
    expect(read('models/review_model.ts').match(/^export /gm)).toHaveLength(2);
    expect(read('models/user_model.ts').match(/^export /gm)).toHaveLength(2);
  });
});

describe('controllers (E01-REQ-69 to E01-REQ-77)', () => {
  test('names the controller files after the resource', () => {
    expect(readdirSync(join(src, 'controllers')).sort()).toEqual([
      'auth_controller.ts',
      'base_controller.ts',
      'health_controller.ts',
      'movie_controller.ts',
      'review_controller.ts',
      'user_controller.ts',
    ]);
  });

  test('BaseController holds the model, takes only it, and builds with new + save', () => {
    const source = read('controllers/base_controller.ts');
    expect(source).toContain('constructor(model: Model<T>) {');
    expect(source).toContain("notFoundMessage = 'Not found';");
    expect(source).toContain('new this.model(req.body)');
    expect(source).toContain('await obj.save()');
    expect(source).toMatch(/export default createController;/);
    expect(source).not.toMatch(/validated/);
  });

  test('the resource controllers extend BaseController and default-export their instance', () => {
    const review = read('controllers/review_controller.ts');
    expect(review).toContain('class ReviewController extends BaseController<IReview>');
    expect(review).toContain('const reviewController = new ReviewController();');
    expect(review).toContain('export default reviewController;');
    const user = read('controllers/user_controller.ts');
    expect(user).toContain('class UserController extends BaseController<IUser>');
    expect(user).toContain('export default userController;');
  });

  test('every handler takes (req: Request, res: Response)', () => {
    for (const file of [
      'base_controller',
      'review_controller',
      'user_controller',
      'auth_controller',
    ]) {
      const source = read(`controllers/${file}.ts`);
      expect(source).not.toMatch(/validated|WithBody|WithUser|Validated</);
      expect(source).toContain('req: Request, res: Response');
    }
  });

  test('the auth controller is four plain functions exported together', () => {
    const source = read('controllers/auth_controller.ts');
    expect(source).not.toMatch(/\bclass\b/);
    expect(source).toContain('export default { register, login, logout, refresh };');
    for (const name of ['register', 'login', 'logout', 'refresh']) {
      expect(source).toContain(`const ${name} = async (req: Request, res: Response)`);
    }
  });

  test('no controller prints with console: caught errors go through logError', () => {
    for (const name of readdirSync(join(src, 'controllers'))) {
      expect({ name, prints: /console\./.test(read(`controllers/${name}`)) }).toEqual({
        name,
        prints: false,
      });
    }
  });
});

describe('middleware lives in src/common (E01-REQ-78 to E01-REQ-82)', () => {
  test('has the four files in common and no middleware or db folder', () => {
    for (const file of ['auth_middleware', 'error_handler', 'not_found', 'validate']) {
      expect(existsSync(join(src, `common/${file}.ts`))).toBe(true);
    }
    expect(existsSync(join(src, 'middleware'))).toBe(false);
    expect(existsSync(join(src, 'db'))).toBe(false);
  });

  test('authenticate is the default export; authorize and isOwnerOrAdmin stay named', () => {
    const source = read('common/auth_middleware.ts');
    expect(source).toContain('export default authenticate;');
    expect(source).toContain('export function authorize(');
    expect(source).toContain('export function isOwnerOrAdmin(');
    expect(source).not.toContain('assertOwnerOrAdmin');
  });

  test('no request carries `validated`', () => {
    for (const file of sourceFiles) {
      expect(`${file}: ${read(file).includes('.validated')}`).toBe(`${file}: false`);
    }
    expect(read('common/express.d.ts')).not.toContain('validated');
  });
});

describe('app and server (E01-REQ-83 to E01-REQ-88)', () => {
  test('app.ts exports the promise with export =', () => {
    const source = read('app.ts');
    expect(source).toContain('const promise = new Promise<Express>(');
    expect(source).toContain('export = promise;');
    expect(source).toContain('.connect(process.env.MONGO_URI as string');
    expect(source).toContain('bodyParser.json()');
    expect(source).toContain('bodyParser.urlencoded({ extended: true })');
    expect(source).not.toMatch(/initApp|createApp|export const API_PREFIX/);
  });

  test('server.ts is the slide code', () => {
    expect(read('server.ts').trim()).toBe(
      [
        "import appPromise from './app';",
        '',
        'const port = process.env.PORT || 3000;',
        '',
        'appPromise.then((app) => {',
        '  app.listen(port, () => {',
        '    console.log(`Movie Reviews server listening at http://localhost:${port}`);',
        '  });',
        '});',
      ].join('\n'),
    );
  });

  test('the health controller reads the connection state itself', () => {
    expect(read('controllers/health_controller.ts')).toContain('mongoose.connection.readyState');
  });
});

describe('services (E01-REQ-89, E01-REQ-90)', () => {
  test('create users with new User().save() and never hash at load time', () => {
    const service = read('services/user_service.ts');
    expect(service).toContain('new User({');
    expect(service).toContain('await user.save()');
    for (const file of sourceFiles.filter((name) => name.startsWith('services'))) {
      expect(read(file)).not.toContain('hashSync');
    }
  });
});

describe('documents are built with new Model(...).save() (checklist row M9)', () => {
  test('leaves no `.create(` in src/controllers or src/services', () => {
    const files = sourceFiles.filter(
      (name) => name.startsWith('controllers') || name.startsWith('services'),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(`${file}: ${/\.create\(/.test(read(file))}`).toBe(`${file}: false`);
    }
  });

  test('review_controller.ts saves a new Review', () => {
    const source = read('controllers/review_controller.ts');
    expect(source).toContain('await new Review({');
    expect(source).toContain('.save()');
  });
});

describe('route files (story 1.10: E01-REQ-93 to E01-REQ-108)', () => {
  const routeFiles = readdirSync(join(src, 'routes')).sort();
  // `docs_route.ts` holds no documented API route.
  const apiRouteFiles = routeFiles.filter((file) => file !== 'docs_route.ts');

  test('names the route files after the resource and has no admin router', () => {
    expect(routeFiles).toEqual([
      'auth_route.ts',
      'docs_route.ts',
      'health_route.ts',
      'index.ts',
      'movie_route.ts',
      'review_route.ts',
      'user_route.ts',
    ]);
  });

  test.each(routeFiles)('%s creates its router with express.Router() and export =', (file) => {
    const source = read(`routes/${file}`);
    expect(source).toContain("import express from 'express';");
    expect(source).toContain('const router = express.Router();');
    expect(source).toMatch(/^export = router;$/m);
    expect(source).not.toMatch(/export const|export default|import \{ Router \}/);
  });

  test('app.ts imports the routers under the lecture names and mounts them without a version prefix', () => {
    const source = read('app.ts');
    for (const [name, file] of [
      ['authRoute', 'auth_route'],
      ['reviewRoute', 'review_route'],
      ['userRoute', 'user_route'],
      ['movieRoute', 'movie_route'],
      ['healthRoute', 'health_route'],
      ['docsRoute', 'docs_route'],
      ['indexRouter', 'index'],
    ]) {
      expect(source).toContain(`import ${name} from './routes/${file}';`);
    }
    for (const mount of [
      "app.use('/', indexRouter);",
      "app.use('/auth', authRoute);",
      "app.use('/reviews', reviewRoute);",
      "app.use('/users', userRoute);",
      "app.use('/movies', movieRoute);",
    ]) {
      expect(source).toContain(mount);
    }
    expect(source).not.toMatch(/api\/v1|API_PREFIX|apiRouter/);
    expect(source).not.toMatch(/adminRoute|moviesRouter|_routes/);
  });

  test('writes each API route as a direct router line with a registerDoc call beside it', () => {
    for (const file of apiRouteFiles) {
      const source = read(`routes/${file}`);
      const lines = source.match(/^router\.(get|post|put|delete)\(/gm) ?? [];
      const docs = source.match(/^registerDoc\(\{$/gm) ?? [];
      expect(`${file}: ${lines.length > 0}`).toBe(`${file}: true`);
      expect(`${file}: ${docs.length}`).toBe(`${file}: ${lines.length}`);
      expect(source).not.toMatch(/defineRoute|router\[/);
    }
  });

  test("movie_route.ts holds Half B's five movie routes", () => {
    expect(read('routes/movie_route.ts').match(/^router\./gm)).toHaveLength(5);
  });

  test('every route that binds a controller method binds it with .bind(controller)', () => {
    for (const file of ['health_route.ts', 'movie_route.ts', 'review_route.ts', 'user_route.ts']) {
      const source = read(`routes/${file}`);
      expect(source).not.toMatch(/Controller\.\w+,?\s*\)/);
      expect(source).toMatch(/Controller\.\w+\.bind\(\w+Controller\)/);
    }
  });
});

describe('registerDoc replaces defineRoute (E01-REQ-99 to E01-REQ-101, E01-REQ-104)', () => {
  test('has no define_route.ts and no defineRoute anywhere in src outside the tests', () => {
    expect(existsSync(join(src, 'common/define_route.ts'))).toBe(false);
    for (const file of sourceFiles) {
      expect(`${file}: ${read(file).includes('defineRoute')}`).toBe(`${file}: false`);
    }
  });

  test('register_doc.ts lists no patch method and takes no router', () => {
    const source = read('common/register_doc.ts');
    expect(source).toContain("export type HttpMethod = 'get' | 'post' | 'put' | 'delete';");
    expect(source).toContain('export function registerDoc(');
    // The comments may say "router"; the code never mentions one.
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code).not.toMatch(/Router|router|RequestHandler|authenticate/);
  });

  test('common/index.ts exports registerDoc', () => {
    expect(read('common/index.ts')).toContain("export { registerDoc } from './register_doc';");
  });
});

describe('docs agree with the structure (E01-REQ-92)', () => {
  const docs = (path: string) => readFileSync(join(root, path), 'utf8');
  const readme = docs('README.md');
  const lectures = docs('_bmad-output/initiative-movie-reviews-api/lectures.md');
  // The changelog lines ("Version ...") may name what was replaced.
  const contract = docs(
    '_bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md',
  ).replace(/^Version \d.*$/gm, '');

  test.each([
    ['README', readme, 'ReviewController'],
    ['the pair contract', contract, 'review_controller.ts'],
  ])('%s names appPromise and the new files and no longer the old ones', (_name, text, name) => {
    expect(text).toContain('appPromise');
    expect(text).toContain(name);
    expect(text).not.toMatch(/initApp\(\)`? *(\(|calls|builds|connects|:)/);
    expect(text).not.toContain('src/middleware');
    expect(text).not.toContain('reviews_controller.ts');
  });

  test.each([
    ['README', readme],
    ['the pair contract', contract],
    [
      'the arch spine',
      docs(
        '_bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md',
      ),
    ],
  ])('%s names registerDoc and not defineRoute (E01-REQ-111)', (_name, text) => {
    expect(text).toContain('registerDoc');
    expect(text).not.toContain('defineRoute');
    expect(text).not.toMatch(/\b(auth|users|reviews|health|docs|movies|admin)_routes\.ts/);
  });

  test('README and the pair contract name the _route.ts files (E01-REQ-111)', () => {
    for (const text of [readme, contract]) {
      for (const file of ['auth_route.ts', 'user_route.ts', 'review_route.ts', 'movie_route.ts']) {
        expect(text).toContain(file);
      }
    }
    expect(contract).toContain('`export = router`');
    expect(readme).toContain('`export = router`');
  });

  test('lectures.md records the route file deviations (E01-REQ-111)', () => {
    expect(lectures).toContain('Kept deviations (story 1.10)');
    expect(lectures).toContain('`registerDoc(');
  });

  test('lectures.md records the API batch deviations and the reason for optimistic concurrency (E01-REQ-149, E01-REQ-153)', () => {
    expect(lectures).toContain('Kept deviations (story 1.11, the API batch)');
    for (const part of [
      '`optimisticConcurrency: true`',
      '`retryOnVersionError`',
      '`VersionError`',
      '`RefreshJWT`',
      '`isOwnerOrAdmin(actor, ownerId)`',
      '`__v`',
    ]) {
      expect(lectures).toContain(part);
    }
    expect(lectures).not.toMatch(/come in the API batch|until the API batch/);
  });

  test('README says no /api/v1 and the pair contract is version 5.1 (E01-REQ-153, E01-REQ-154)', () => {
    expect(readme).toContain('There is no `/api/v1` prefix');
    expect(readme).toContain('(version 5.1)');
  });

  test('lectures.md records the app promise and its deviations', () => {
    expect(lectures).toContain('Kept deviations (story 1.9)');
    expect(lectures).toContain('`export =`');
  });
});

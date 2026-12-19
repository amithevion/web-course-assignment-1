# Movie Reviews API: lectures checklist (consolidated)

## 1. Intro

**What was checked.** Five reviewers audited `main` at `cdd6d0b` against the five lecture decks, slide by slide and code example by code example: `01A.md`, `01B.md`, `01C.md`, `02A.md` and `02B.md`. This file merges their rows into one checklist and removes the duplicates. Each claim that matters was checked against the repo, and the file:line references below come from that check. Wherever the decks disagree, the slides were re-rendered and read directly. Slides checked this way: 01C s16, s34, s36, s37, s39, s40, s41, s42; 02A s13, s27, s40, s53, s55, s56, s60; 02B s5, s11, s15, s18, s19, s20, s22, s27.

The assignment brief (`מטלה 1.docx`) requires the following: Node, Express, TypeScript, MongoDB via Mongoose, separation of responsibilities, a REST API documented with Swagger, user management with JWT, Unit, Integration and API tests with TDD, Git and GitHub with frequent commits, an orderly project structure, error handling and data validation, and a permissions system. Which operations need a login is left to the students. The system must also "work correctly and logically".

**Conflict rule.** The decks are taught in the order 01A → 01B → 01C → 02A → 02B. When two decks show the same thing differently, the later deck wins. Inside one deck, the later slide wins.

**Translation rule.** The project is TypeScript. When a deck shows JavaScript (`require`, `module.exports`, `.js`), its names, structure and order are kept, but it is written in the TS form that 01C teaches: `import`, `export default` or `export =` as 01C and 02A s13 show, and `.ts` file names.

**Status values:**
- **FIX**: the project must change to match the slides.
- **KEEP**: the deviation stays, for one of two reasons. (a) The brief requires it. (b) The tool version forces it. A third case is marked **KEEP (addition)**: something no slide covers and that replaces nothing a slide shows, such as helmet or Swagger.
- **MATCH**: the project already does what the slides show.

The "Changes the API?" column says **yes** when the HTTP API changes. It says **no (contract)** when the HTTP API stays the same but a name pinned in the pair contract changes (file, export, env var, helper or field name). It says **no** otherwise.

**Reviewer claims dropped or corrected after checking:**
- 02B said `.testenv` is not taught and that `lectures.md:25` is wrong. That is false: 02A s56 shows `dotenv.config({ path: './.testenv' })`. The decks really disagree here (see the conflicts table).
- 02A A7 ("`auth_routes.ts` MATCH") and 02B A35 ("`_routes` MATCH") are overruled. The TS slides (01C s34/s42, 02A s13) and the final 02B slide (s18) all use `<singular>_route`.
- 01A A-25 (code at the repo root, no `src/`) and 01A/01B (`controllers/post.js`) are superseded by 01C (`src/`, `post_controller.ts`).
- 01C B27 left the other BaseController method names open. No slide names them; 01C s44 only says "add all the functions". Only `post` is pinned.
- `lectures.md` has four false or outdated claims. (1) Line 22 cites `initApp` as lecture material, but no deck uses that name; the slides use a promise imported as `appPromise`. (2) Line 24 says `module: commonjs`, but `tsconfig.json:5` has `node16`. (3) Line 25 lists only `.testenv`. (4) Line 31 says "Merged branches are deleted", but `git branch -a` shows 11 `origin/a/*` and 3 local merged branches.
- Line numbers were corrected where reviewers were off by one. For example, `PORT=3000` is `.env.example:11`, not `:10`.

### Deck conflicts settled

| # | Thing | Decks | Winner and why |
|---|---|---|---|
| K1 | Test env file | 02A s56: `.testenv` loaded by an `if (NODE_ENV == 'test')` block. 02B s15: `.env.test` loaded by a root `jest.setup.js` listed in `setupFiles` | **02B**: `.env.test` plus root `jest.setup.ts` (later deck). Note: 02B's title slide says "שיעור 3" and its code is still JS, so it may have been taught earlier than 01C/02A. The rule given here makes it win anyway. |
| K2 | Route file name | 01A/01B `post_routes.js`; 01C s34/s42 `post_route.ts`; 02A s13 `auth_route.ts` (TS), s40 `auth_routes.js`; 02B s11 `post_routes`, s18 (final) `student_route`/`post_route` | **`<singular>_route.ts`**: every TS slide and the final 02B slide agree |
| K3 | Controller file name | 01A/01B `controllers/post.js`; 01C s41 `post_controller.ts`; 02A s13 imports `../controllers/auth.js`; 02B s27 coverage report lists `student_controller.js` | **`<singular>_controller.ts`**: 02B is the latest and agrees with 01C |
| K4 | Mongo URL env var | 01B s5 / 02B s11 `DATABASE_URL`; 01C s26 / 02B s18 `MONGO_URI` | **`MONGO_URI`**: the final slide (02B s18) |
| K5 | Access-token expiry var | 02A s27-28 `JWT_TOKEN_EXPIRATION`; 02A s55 and 02B s26 `TOKEN_EXPIRATION` | **`TOKEN_EXPIRATION`** (later slide and later deck). The secret is `ACCESS_TOKEN_SECRET` (02A s27-28; no slide says `TOKEN_SECRET`). |
| K6 | Refresh-token array field | 02A s38 `tokens`; s60 `refresh_tokens` | **`refresh_tokens`** (s60, the TS slide) |
| K7 | Refresh handler and path | s40-41 handler `refreshToken`, route `POST /refreshToken`; s51 test calls `GET /auth/refreshToken`; s60 handler `const refresh` | Handler **`refresh`** (s60). Path **`POST /auth/refreshToken`**: only s40 and s51 show a path, and the route definition (s40, POST) beats the test call. |
| K8 | Refresh and logout errors | s41 `sendStatus(401)` / 403; s60 `sendError(...)` (400); s43 logout 403 | Refresh: **400 via `sendError`** (s60, later). Logout: **403** (s43 is the only logout slide). |
| K9 | `authenticate` on logout | s40 puts it on the route; s43 verifies a refresh token from the same header | **No `authenticate`** (s43 is later and the two cannot work together) |
| K10 | Token claim | s27/s39 sign `{'_id': user._id}`; s41 reads `userInfo._id`; s60 casts to `TokenInfo = { id: string }` | **`_id`**, with `type TokenInfo = { _id: string }`. s60 does not show the sign call, and the read side must match what is signed. s27, s39 and s41 sign and read `_id`. |
| K11 | Body parsing | 01B s21 crosses out `body-parser` and uses `express.urlencoded({extended:false})` + `express.json()`; 02B s11/s18 use `bodyParser.json()` + `bodyParser.urlencoded({ extended: true })` | **02B s18**: `body-parser`, `json()` then `urlencoded({ extended: true })` |
| K12 | `test` script | 01C s21/s37 `tsc && jest --detectOpenHandles --forceExit`; 02A s55 and 02B s26 `--runInBand`, `--coverage`; 02B s27 `jest --detectOpenHandles --coverage --forceExit` | **`tsc && jest --detectOpenHandles --coverage --forceExit --runInBand`**: 02B s27's flags in its order, 01C's `tsc &&` (TS), and `--runInBand` from both "Important config" slides |
| K13 | jest config file | 01C s22/s27 `jest.config.ts`; 02A s55 "jest config json file"; 02B s15 `jest.config.js` | **`jest.config.ts`** (translation rule) with 02B's content: `setupFiles`, `testEnvironment`, plus 02A/02B s26 `testTimeout`/`testMatch` |
| K14 | `start` script | 01C s21 `tsc && node dist/app.js`; s37 `tsc && node dist/src/server.js` | **s37** |
| K15 | Route param | 01B s23 `/:id`; 01C s34 `/:postId`; 02A s30 `/:id` | **`/:id`** (02A) |
| K16 | Error body | 01B `{ error: err.message }` (404) / `{status:'fail', message}` (400); 01C s40 `{ message: error }`; 02A s21 `sendError(res,msg)` → `res.status(400).send({status:'fail', message})` | **`sendError` shape `{ status: 'fail', message }`**: the latest deck's error helper. 01C's `{ message: error }` serialises an Error to `{}`. |
| K17 | Router variable in the app file | 01A s48, 02A s14, 02B s11 `postRouter`/`authRouter`/`indexRouter`; 02B s18 (final) `studentRoute`/`postRoute` | **`<resource>Route`** for resource routers (s18). **`indexRouter`** for the index router (the only name shown for it). |
| K18 | `afterAll` form | 02A s53 `async` + `connection.close()`; 01C s36 and 02B s20 `(done) => { mongoose.connection.close(); done(); }` | **02B s20** form |
| K19 | Register response status | 02A s22-23/s47: 200 | **200**. `lectures.md` "kept on purpose" (201) has no brief or tool reason. |

## 2. Checklist

### 2.1 Project setup and scripts

| # | Item | Lecture (deck + slide) | Main today (file:line) | Status | Changes the API? |
|---|---|---|---|---|---|
| S1 | `npm init` fields `main`, `author`, `license` | 01A s21-22 | package.json:1-8 has name, version, description, private, engines; no `main`/`author`/`license` | FIX: add `"main": "dist/src/server.js"`, `"author": "<both partners>"`, `"license": "ISC"` — DONE in batch 1 | no |
| S2 | Express as a dependency (`npm install express`); `@types/express@4.17.1` | 01A s30-31; 01C s17 | package.json:25 `express 5.3.0`, :37 `@types/express 5.0.6` | KEEP (b): `npm install express` installs v5 today, and the types must match the installed major | no |
| S3 | nodemon devDependency + `devstart` script | 01A s35; 01C s20-21 | package.json:10 `nodemon ./src/server.ts`, :47 | MATCH (server is the entry after the 02B s19 split) | no |
| S4 | `start` = `tsc && node dist/src/server.js` | 01C s37 (beats s21) | package.json:12 `tsc -p tsconfig.build.json && node dist/server.js` | FIX — DONE in batch 1 | no |
| S5 | `test` = `tsc && jest --detectOpenHandles --coverage --forceExit --runInBand` | 01C s21/s37; 02A s55; 02B s5, s26, s27 (K12) | package.json:16 `tsc --noEmit && jest --runInBand` | FIX — DONE in batch 1 | no |
| S6 | Coverage in the `test` script, no separate script | 02B s5, s27 | package.json:17 `test:coverage` | FIX: delete `test:coverage` — DONE in batch 1 | no |
| S7 | One-file test script `test_p` | 01C s37 | none | FIX: `"test_auth"`, `"test_review"`, `"test_user"` = `tsc && jest ./src/tests/<x>.test.ts --detectOpenHandles --forceExit` — DONE in batch 1 (scripts added now; their test files were written in batch 4, story 1.12) | no |
| S8 | `lint` = `eslint . --ext .ts` | 01C s19, s21 | package.json:13 `eslint .` | KEEP (b): ESLint 9+ flat config removed `--ext` (project has ESLint 10.17; eslint.config.mjs:9 selects `**/*.ts`) | no |
| S9 | Extra scripts `build`, `typecheck`, `format` | not on slides (01C s14 lists Prettier) | package.json:11,14,15 | FIX: delete `build` (it uses `tsconfig.build.json`, see T8). KEEP (addition): `typecheck`, `format` — DONE in batch 1 (`build` deleted) | no |
| S10 | `seed` script points to a missing file | not a lecture point | package.json:18 `ts-node scripts/seed.ts`; `scripts/` does not exist; tsconfig.json:18 includes `"scripts"` | FIX (repo bug): remove the line and the `"scripts"` include now. Half B adds both back with `scripts/seed.ts` — DONE in batch 1 | no (contract: Half B owns `scripts/`) |
| S11 | jsonwebtoken, bcrypt, @types/bcrypt, @types/jsonwebtoken, typescript, ts-node, ts-jest, @types/jest, jest, supertest | 02A s10, s60; 01C s15-22; 02B s4 | package.json:20-54 | MATCH | no |
| S12 | `body-parser` dependency | 02B s11, s18 (K11) | none | FIX: add `body-parser` + `@types/body-parser` — DONE in batch 1 (dependency added; `app.ts` uses it in batch 2) | no |
| S13 | `.env` with `PORT`, port 3000 | 01A s36; 02B s19 | .env.example:11; .gitignore:4 ignores `.env` | MATCH | no |
| S14 | Env read straight from `process.env.X` where used; `dotenv.config()` at app start | 01A s36, s48; 01B s5; 02A s27, s29; 02B s11, s19 | src/config/env.ts:1-75 (zod `config`, the only reader); app.ts:9 | FIX: delete `src/config/env.ts`; `dotenv.config()` at the top of app.ts; read `process.env.*` in place — DONE in batch 1 | no (contract: `config` export in 3.4) |
| S15 | Mongo URL `MONGO_URI` | 01C s26; 02B s18 (K4) | `MONGODB_URI`: .env.example:4, .testenv:5, env.ts:31, app.ts:52, tests/helpers/global_setup.ts:12, README | FIX: rename — DONE in batch 1 | no (contract) |
| S16 | `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `TOKEN_EXPIRATION` | 02A s27-28, s55; 02B s26 (K5) | `TOKEN_SECRET` (env.ts:33, .env.example:6, .testenv:7); the other two MATCH | FIX: `TOKEN_SECRET` → `ACCESS_TOKEN_SECRET` — DONE in batch 1 | no (contract) |
| S17 | `REFRESH_TOKEN_EXPIRATION` | 02A s36 says to limit the refresh lifetime; no name shown | env.ts:37 | KEEP (addition) | no |
| S18 | Salt rounds: `bcrypt.genSalt(10)` | 02A s22 | `BCRYPT_ROUNDS` env (env.ts:38, .testenv:11) | FIX: delete the var; `genSalt(10)` — DONE in batch 1 (`genSalt(10)` + `hash`; the decoy hash goes with U2 in the API batch) | no (contract) |
| S19 | Test env: root `jest.setup.ts` with `dotenv.config({ path: ".env.test" })`, listed in `setupFiles` | 02B s15 (K1) | `.testenv`; env.ts:6-15; jest.config.ts:13 → src/tests/helpers/env_setup.ts | FIX: rename `.testenv` → `.env.test`; add root `jest.setup.ts`; delete env_setup.ts — DONE in batch 1 | no (contract 3.6) |
| S20 | Secrets made with `openssl rand -hex 64` | 02A s28 | .env.example:5; README | MATCH | no |

### 2.2 tsconfig and ESLint

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| T1 | `"module": "commonjs"` | 01C s16 | tsconfig.json:5 `node16` | FIX — DONE in batch 1 | no |
| T2 | `"moduleResolution": "node"` | 01C s16 | tsconfig.json:6 `node16` | KEEP (b): TS 6.0.3 rejects `node`/`node10` (TS5107, checked by reviewer 01C). Delete the line: `node16` is invalid once `module` is `commonjs`. — DONE in batch 1 (line removed) | no |
| T3 | `"target": "es6"` | 01C s16 | tsconfig.json:3 `ES2023` | FIX — DONE in batch 1 | no |
| T4 | `esModuleInterop`, `sourceMap`, `outDir: "dist"`, `strict` | 01C s16 | tsconfig.json:9-15 | MATCH | no |
| T5 | `"lib": ["es2015"]` | 01C s16 (placed outside `compilerOptions`, so tsc ignores it) | tsconfig.json:4 `ES2023` | KEEP until `tsc` passes without it: the slide's `lib` has no effect, so there is nothing to copy. Remove it if the code still type-checks. — DONE in batch 1 (`lib: ["ES2023"]` kept: `tsc` fails without it, `Error` `cause`) | no |
| T6 | `rootDir` | not on the slide | tsconfig.json:7 `"."` | KEEP (b): TS 6 requires `rootDir` with `outDir` (TS5011). `"."` gives `dist/src/server.js`, as in 01C s37. | no |
| T7 | Extra options: `types`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `isolatedModules`, `skipLibCheck`, `forceConsistentCasingInFileNames`, `ts-node.files` | not on 01C s16 | tsconfig.json:6-20 | FIX: remove them all. Put back only an option without which `tsc`/`nodemon` fails, with the reason in `lectures.md`; `types` and `ts-node.files` are likely needed. — DONE in batch 1 (`types` and `ts-node.files` kept, `lib` and `rootDir` kept; see `lectures.md`) | no |
| T8 | Plain `tsc` (one tsconfig) | 01C s18, s21, s37 | tsconfig.build.json (second config, excludes tests) | FIX: delete it — DONE in batch 1 | no |
| T9 | ESLint via `npm init @eslint/config`, TS, ES modules, Node | 01C s19 | eslint.config.mjs:1-15 (no Node globals) | MATCH, except FIX: add devDependency `globals` and `{ languageOptions: { globals: globals.node } }` — DONE in batch 1 | no |
| T10 | `import { Request, Response } from "express"` | 01C s24, s40 | `import type {...}` forced by eslint.config.mjs:12 `consistent-type-imports` (e.g. base_controller.ts:1) | FIX: delete the rule; use value imports — PARTLY DONE in batch 1: the rule is deleted; value imports follow in the batches that rewrite each file | no |
| T11 | jest config as `/** @type ... */ export default {...}` | 01C s22, s27 | jest.config.ts:1-3, 22 (`import type { Config }`, `const config`) | FIX to the slide form. KEEP (b) on the type name: ts-jest 29 no longer exports `InitialOptionsTsJest`, so write `/** @type {import('ts-jest').JestConfigWithTsJest} */` — DONE in batch 1 | no |
| T12 | jest config contents: `preset: "ts-jest"`, `testEnvironment: "node"`, `roots: ['<rootDir>/src/']`, `testTimeout: 10000`, `testMatch: ["**/?(*.)+(spec\|test).ts"]`, `setupFiles: ["./jest.setup.ts"]` | 01C s27; 02A s55; 02B s15, s26 | jest.config.ts:4-8 MATCH; :7 drops `spec`; :11 `maxWorkers`, :13 setupFiles path, :15-16 global setup/teardown, :17-19 coverage keys | FIX: use exactly these six keys (`--runInBand` sits in the script). Coverage still lands in `coverage/lcov-report` by default. — DONE in batch 1 | no |
| T13 | nodemon with ts-node | 01C s20 | package.json:51; nodemon.json | MATCH; nodemon.json is KEEP (addition) | no |

### 2.3 Folder layout and file names

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| F1 | `src/` for TS, `dist/` for JS; `src/models`, `src/controllers`, `src/routes`, `src/tests` | 01C s22, s25-42 (supersedes the 01A root layout) | all present; .gitignore:2 `dist/` | MATCH | no |
| F2 | `src/routes/index.ts` with `indexRouter` (`router.get('/', ...)`) | 01A s42-44, s48; 02B s9, s11 | missing; `GET /` answers 404 (middleware/not_found.ts:5-8) | FIX — DONE in batch 3 (file written) and in batch API (mounted at `/`, story 1.11) | yes (new `GET /`) |
| F3 | Route files `<singular>_route.ts` | K2 | routes/auth_routes.ts, reviews_routes.ts, users_routes.ts, movies_routes.ts, admin_routes.ts, health_routes.ts, docs_routes.ts | FIX: rename to `auth_route.ts`, `review_route.ts`, `user_route.ts`, `movie_route.ts`, `health_route.ts`, `docs_route.ts`. Half B's admin user routes go into `user_route.ts` (one router per resource), so `admin_routes.ts` is deleted. — DONE in batch 3: the six files are renamed, `admin_routes.ts` is deleted, `movie_route.ts` is an empty router, and Half B adds its admin lines at the end of `user_route.ts` | no (contract: file names and ownership) |
| F4 | Controller files `<singular>_controller.ts` | K3 | controllers/reviews_controller.ts, users_controller.ts (plural); auth_controller.ts, base_controller.ts, health_controller.ts MATCH | FIX: `review_controller.ts`, `user_controller.ts`; Half B: `movie_controller.ts` (contract says `movies_controller.ts`), admin handlers in `user_controller.ts` — DONE in batch 2 for `review_controller.ts` and `user_controller.ts` (`movie_controller.ts` and the admin handlers are the partner's) | no (contract) |
| F5 | Model files `<singular>_model.ts` | 01B s19; 01C s25, s39; 02B s16 | models/review_model.ts, user_model.ts, movie_model.ts | MATCH | no |
| F6 | Middleware in `src/common/` (`common/auth_middleware`) | 02A s29, s30, s40 | src/middleware/auth_middleware.ts, error_handler.ts, not_found.ts, validate.ts | FIX: move all four to `src/common/`; delete `src/middleware/` — DONE in batch 2 | no (contract: Half B imports `authenticate`) |
| F7 | API test files directly in `src/tests/`, one per resource (`post.test.ts`, `auth.test.js`, `student.test.js`) | 01C s36-37; 02B s6, s20 | 19 files in src/tests/api/ named `<resource>-<op>.test.ts` (e.g. reviews-create.test.ts) | FIX: `src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts`, `docs.test.ts` (Half B: `movie.test.ts`) | no (contract 3.6) |
| F8 | Unit and integration test folders | no slide; the brief requires Unit, Integration and API tests | src/tests/unit/ (22 files), src/tests/integration/ (17 files), kebab-case | KEEP (a) for the two folders. FIX the names: snake_case after the module under test, e.g. `unit/token_service.test.ts`, `integration/base_controller.test.ts` — DONE in batch 4 (story 1.12) | no |
| F9 | No test helper module: hooks and the app sit in each test file | 01C s36; 02A s53; 02B s20 | src/tests/helpers/ (11 files: `setupTestDb`, `api`, `createUser`, `loginAs`, `bearer`, factories, global setup) | FIX: delete the folder (see X3-X10) — DONE in batch 4 (story 1.12): the folder is deleted; each file writes its own hooks | no (contract 3.6 helper table) |
| F10 | DB connection inside the app module | 01B s5; 02B s11, s18 | src/db/connect.ts:11-22 | FIX: move into app.ts (A3); delete `src/db/`. The health check reads `mongoose.connection.readyState` itself. — DONE in batch 2 | no |
| F11 | `src/config/` | not on slides | src/config/env.ts | FIX: delete (S14) — DONE in batch 1 | no (contract) |
| F12 | `src/services/`, `src/schemas/`, `src/contracts/`, `src/docs/` | not on slides | present | KEEP (a): the brief asks for separation of responsibilities, validation and Swagger. No slide shows where these go. | no |
| F13 | `request.rest` at the repo root (REST Client, `###` separators) | 01A s33-34, s49; 01B s24-27, s32, s40; 01C s35; 02A s15, s31-33 | none | FIX: add it, one block per route, with `Content-Type: application/json` and `Authorization: JWT <token>` — DONE in batch API (story 1.11): root `request.rest` | no |

### 2.4 App, server and DB connection

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| A1 | App and server split: `server` listens, `app` resolves after Mongo connects | 02B s10, s16-19 | app.ts:51-54; server.ts:5-9 | MATCH (concept) | no |
| A2 | App module exports the promise itself (`const promise = new Promise(...)`, `export = promise`), imported as `appPromise` | 02B s18-20; 01C s23 (`export = `), s36 (`appPromise`) | app.ts:19, 26, 51 export `API_PREFIX`, `createApp()`, `initApp()` (that name is in no deck) | FIX — DONE in batch 2 | no (contract: `initApp`/`createApp`) |
| A3 | Inside the promise: `const db = mongoose.connection; db.on("error", (error) => console.log(error)); db.once("open", () => console.log("Connected to Database"));` then `mongoose.connect(process.env.MONGO_URI).then(() => { console.log("pass mongo connect"); const app = express(); ...; resolve(app); }).catch((err) => { console.log(err); })` | 02B s18 (also 01B s5-6) | db/connect.ts:11-13 has only `mongoose.connect`; no listeners and no logs | FIX — DONE in batch 2 | no |
| A4 | Connect options `useNewUrlParser`, `useUnifiedTopology` | 02B s18; 01C s26 | not passed; `runtimeAdapters: { os }`, `serverSelectionTimeoutMS: 5000` (connect.ts:12) | KEEP (b): Mongoose 9 has no such options. KEEP (b): `runtimeAdapters` (the driver's dynamic `import('os')` fails in the Jest sandbox, connect.ts:4-10). FIX: drop `serverSelectionTimeoutMS`. — DONE in batch 2 | no |
| A5 | `app.use(bodyParser.json()); app.use(bodyParser.urlencoded({ extended: true }));` | 02B s18 (K11) | app.ts:34 only `express.json()` | FIX — DONE in batch 2 | no |
| A6 | One `app.use('/<resources>', <x>Route)` per router, plural paths, no version prefix | 01A s41, s48; 02A s14; 02B s11, s18 (`/students`, `/posts`); 01C s35 | app.ts:19, 39 `app.use('/api/v1', authRouter, usersRouter, reviewsRouter, moviesRouter, adminRouter)` | FIX: `/auth`, `/reviews`, `/movies`, `/users`, plus `app.use('/', indexRouter)` — DONE in batch API (story 1.11) | yes |
| A7 | Router names in app.ts: `authRoute`, `reviewRoute`, `userRoute`, `movieRoute`, `indexRouter` | K17 | app.ts:6-17 `healthRouter`, `authRouter`, ... | FIX — DONE in batch 3: `app.ts` imports `authRoute`, `reviewRoute`, `userRoute`, `movieRoute`, `healthRoute` and `docsRoute`; `indexRouter` is not imported until the API batch mounts it (an unused import fails lint) | no |
| A8 | `server.ts`: `const port = process.env.PORT \|\| 3000;` `appPromise.then((app) => { app.listen(port, () => { console.log(\`Example app listening at http://localhost:${port}\`); }); });` | 02B s19 | server.ts:1-22 (`initApp()`, `config.PORT`, other log text, SIGINT/SIGTERM shutdown, `.catch` + `process.exit(1)`) | FIX: the slide's code in TS (`import appPromise from "./app"`) — DONE in batch 2 | no |
| A9 | CORS open | 01C s35 (`Access-Control-Allow-Origin: *`) | app.ts:32 `cors()` | MATCH | no |
| A10 | helmet, morgan | not on slides | app.ts:31, 33 | KEEP (addition) | no |
| A11 | `registerHalfAPorts()` before the app is used | not on slides (pair split) | app.ts:29 | KEEP (addition; pair work is required by the brief). Call it inside the promise before `resolve(app)`. — DONE in batch 2 | no |
| A12 | Swagger UI router at the root | not on slides | app.ts:40 `docsRouter` | KEEP (a): Swagger | no |

### 2.5 Routes

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| R1 | Route file form: `import express from "express"; const router = express.Router(); ... export = router;` | 01C s34, s42; 02A s13 (TS, `export = router`); 01A s40 | `import { Router }`, `export const reviewsRouter: Router = Router()` (reviews_routes.ts:1, 39; same in all 7 files) | FIX — DONE in batch 3 (`import express` and `const router = express.Router()` first, as in the checklist snippet; `export = router`) | no (contract: router export names) |
| R2 | Each route is a direct `router.<verb>(path, [authenticate,] controller.method.bind(controller))` line | 01C s42-43; 02A s13, s30, s40 | `defineRoute(router, { method, path, auth, request, responses, handler })` (common/define_route.ts:124-156 calls `router[method]` at :154) | FIX: explicit router lines. Keep the OpenAPI registration (KEEP (a), Swagger) as a separate call beside each line, e.g. `registerDoc({ method, path, ... })`, that never touches the router. — DONE in batch 3: `registerDoc({...})` in `src/common/register_doc.ts`, beside each route line; `defineRoute` and `define_route.ts` are deleted | no (contract: `defineRoute` in 3.4) |
| R3 | Paths relative to the mount, with `:id` | 01B s23; 02A s30 (K15) | absolute OpenAPI paths `/reviews/{id}`, `/movies/{movieId}/reviews` (reviews_routes.ts:43-140) | FIX — DONE in batch API (story 1.11) | yes |
| R4 | One review router with the five CRUD routes `POST /`, `GET /`, `GET /:id`, `PUT /:id`, `DELETE /:id` | 01B s20, s23; 02B s22-25 | create/list only nested at `/movies/{movieId}/reviews` (reviews_routes.ts:41-86); `/users/me/reviews` (:138-157) | FIX — DONE in batch API (story 1.11) | yes |
| R5 | List filtering through query params (`?sender=`, `?stid=`) | 01B s41-42; 02B s24 | no query filters; filtering by path segment or by token | FIX: `GET /reviews?movie=<id>`, `GET /reviews?user=<id>`; Half B `GET /movies?<filters>` the same way — DONE in batch API (story 1.11) | yes |
| R6 | Update is `PUT` | 01A s26; 01B s23 | reviews_routes.ts:103 | MATCH. FIX: delete `'patch'` from `HttpMethod` (define_route.ts:12) if any typed method list survives R2. — DONE in batch 3 (`HttpMethod` of `registerDoc` is `get`, `post`, `put`, `delete`) | no |
| R7 | `authenticate` written in the route line of each restricted route | 02A s30 | added inside `defineRoute` when `auth !== 'public'` (define_route.ts:124-125) | FIX (with R2). Public GETs: KEEP (a), because the brief leaves which operations need a login to the students. — DONE in batch 3: `authenticate` is written in each route line; `route-files.test.ts` pins that the documented security matches it | no |
| R8 | Auth routes `POST /register`, `/login`, `/logout`, `/refreshToken` on a router mounted at `/auth` | 02A s13, s14, s40 (K7) | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` (auth_routes.ts:36, 60, 84, 108) under `/api/v1` | FIX: `/refresh` → `/refreshToken` — DONE in batch API (story 1.11) | yes |
| R9 | No `authenticate` on logout | 02A s43 (K9) | auth_routes.ts:113 `auth: 'public'` | MATCH | no |
| R10 | `GET /` answers through `indexRouter` with `res.send(...)` | 01A s32, s43, s49; 02B s9 | 404 | FIX (F2) — DONE in batch API (story 1.11) | yes |
| R11 | `/health` | not on slides | health_routes.ts:18; mounted at root and `/api/v1` (app.ts:37-38) | KEEP (addition) at the root only. `/api/v1/health` goes with the prefix. — DONE in batch API (story 1.11) | yes (`/api/v1/health` removed) |
| R12 | `GET /users/me` | not on slides (brief: user management) | users_routes.ts:10 | KEEP (addition); becomes `router.get('/me', authenticate, ...)` in `user_route.ts` | no (path stays `/users/me` once the prefix is dropped) |
| R13 | `/api-docs`, `/api-docs.json` | not on slides | docs_routes.ts | KEEP (a): Swagger | no |

### 2.6 Controllers

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| C1 | Generic `BaseController<T>` class holding the model | 01C s29-30, s38, s40, s44 | base_controller.ts:20 | MATCH | no |
| C2 | Member form `model: Model<T>; constructor(model: Model<T>) { this.model = model; }` | 01C s40 | base_controller.ts:21-25 (`protected readonly model`, extra `notFoundMessage` parameter) | FIX: slide form; the 404 text becomes an overridable field `notFoundMessage = 'Not found'` — DONE in batch 2 | no (contract 3.4 signature) |
| C3 | Create method named `post` | 01C s31-32, s40, s42-43 | `create` (base_controller.ts:79; reviews_controller.ts:77; bound at reviews_routes.ts:85) | FIX — DONE in batch 2 | no (contract) |
| C4 | `post`: `console.log(req.body); const obj = new this.model(req.body); try { const savedObj = await obj.save(); res.status(201).json(savedObj); } catch (error) { console.log(error); sendError(res, ...) }` | 01C s40 (error body per K16) | base_controller.ts:79-83 (`this.model.create`, DTO, no try/catch) | FIX — PARTLY DONE in batch 2: `post` is `new this.model(req.body)` + `save()` in a try/catch that logs; the `sendError` body and the response shape come in the API batch | yes (response body, see C11) |
| C5 | `getAll`, `getById`, `update`, `del` names | no slide names them (01C s44) | base_controller.ts:68-103 | MATCH | no |
| C6 | `createController` factory as the default export of base_controller.ts | 01C s40-41 | missing; only `export class BaseController` | FIX: add `const createController = <T>(model: Model<T>) => new BaseController<T>(model); export default createController;` and keep `export class BaseController` for inheritance (s44) — DONE in batch 2 | no (contract) |
| C7 | Resource controller instance: singular camelCase, default export (`const postController = createController<IPost>(Post); export default postController;`, or a subclass when behaviour differs) | 01C s41, s44 | `export class ReviewsController ... export const reviewsController` (reviews_controller.ts:70, 244); users_controller.ts:16, 37 | FIX: `class ReviewController extends BaseController<IReview>`, then `const reviewController = new ReviewController(); export default reviewController;` (the same for `userController`) — DONE in batch 2 | no (contract) |
| C8 | Bind methods when passing them to routes | 01C s42-43 | every route binds (reviews_routes.ts:60, 85, 99, 119, 135, 157, ...) | MATCH | no |
| C9 | Handler signature `(req: Request, res: Response)` | 01C s24, s40; 02A s60 | custom request types `Validated<...>`, `WithBody<T>` (reviews_controller.ts:23; auth_controller.ts:127) | FIX — DONE in batch 2 | no |
| C10 | Handlers read `req.params.id`, `req.query.x`, `req.body.x` | 01B s22, s39, s42; 01C s40 | `req.validated.params/query/body` (reviews_controller.ts:81, 90, 110, 119; auth_controller.ts:181-193); base_controller.ts:44, 69, 80 | FIX: `validate` writes the parsed values back to `req.body`/`req.params` (and `req.query` through `Object.defineProperty`, since Express 5 makes it a getter); handlers read only those — DONE in batch 2 | no (contract 3.4 says "never read raw `req.query`") |
| C11 | Responses send the stored document as-is (`_id`, `__v`) | 01B s32, s40; 01C s35-36; 02A s53 (`res.body._id`); 02B s22 (`toHaveProperty("_id")`) | DTO mapping: `id`, no `__v` (base_controller.ts:28-31; reviews_controller.ts:52-62; user_service.ts:34-42) | FIX: send the documents. KEEP (a): the user's `password` and `refresh_tokens` never leave (`select: false`, and strip them from a freshly saved doc). A working permission system must not hand out password hashes. — DONE in batch API (story 1.11) | yes |
| C12 | Get-all returns a plain array | 01B s37; 02B s24 (`res.body[0]`) | paged envelope `{data, meta}` (base_controller.ts:55-71; common/paging.ts) | FIX: `res.status(200).json(await this.model.find(this.listFilter(req)))`; delete paging — DONE in batch API (story 1.11) | yes |
| C13 | Auth controller: plain `async (req: Request, res: Response)` functions `register`, `login`, `logout`, `refresh`, exported together; imported in the route as `auth` | 02A s12, s13, s40, s60 (K3, K7) | `class AuthController` with helper methods and an `authController` instance (auth_controller.ts:134-216) | FIX: `export default { register, login, logout, refresh };`, `import auth from "../controllers/auth_controller"` — DONE in batch 2 | no |
| C14 | A try/catch in every handler | 01B s28, s37, s39, s41-42; 01C s40; 02A s21, s27, s41, s43 | none; errors are thrown and Express 5 forwards them to errorHandler (app.ts:43) | FIX (see E2) — DONE in batch API (story 1.11) | yes (error bodies) |
| C15 | `console.log('<handler name>')` at the start of handlers, `console.log(req.body)` in `post` | 01C s40; 02A s12, s27, s40 | no logging | FIX (low): add these logs. Never log the body in auth handlers; the slides log only the handler name there. — PARTLY DONE in batch 2: `post` logs `req.body` and each auth handler logs its name; the other handlers log nothing | no |
| C16 | Services hold shared logic (rating totals, cascades) | not on slides | src/services/* | KEEP (a): separation of responsibilities | no |

### 2.7 Models

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| M1 | `import mongoose from "mongoose"`; `new mongoose.Schema<I>({...})`; `mongoose.Schema.Types.ObjectId` | 01C s25, s39; 02A s18 | `import mongoose, { Schema }` + `new Schema` (review_model.ts:1, 14; user_model.ts:1, 17; movie_model.ts:7, 30) | FIX — DONE in batch 2 | no |
| M2 | Interface named `I<Entity>` | 01C s25, s39 | `ReviewAttrs`, `UserAttrs`, `MovieAttrs` (review_model.ts:4; user_model.ts:5; movie_model.ts:12) | FIX: `IReview`, `IUser`, `IMovie` — DONE in batch 2 | no (contract: `MovieAttrs`) |
| M3 | Schema const not exported | 01B s19; 01C s39 | `export const reviewSchema/userSchema/movieSchema` | FIX: make them module-private; tests use `Review.schema` — DONE in batch 2 | no (contract 3.6) |
| M4 | `const Review = mongoose.model<IReview>("Review", reviewSchema); export default Review;` | 01C s39; 02B s16 (`Student`) | `export const ReviewModel: Model<...> = mongoose.models.Review ?? mongoose.model(...)` (review_model.ts:37-39; user_model.ts:28-30; movie_model.ts:75-77) | FIX: entity-name const, default export, no re-registration guard — DONE in batch 2 | no (contract: `MovieModel`) |
| M5 | Singular capitalised model name → plural collection | 01B s12, s19 | `'Review'`, `'User'`, `'Movie'` | MATCH | no |
| M6 | `{ type, required }` fields; domain fields and validators | 01B s8, s19; 01C s39 | all models | MATCH (slide models are minimal examples; extra fields such as `name` and `role` are domain data) | no |
| M7 | User password field `password` (holds the bcrypt hash) | 02A s18, s26 | `passwordHash` (user_model.ts:5, 17; user_service.ts:60-62) | FIX — DONE in batch 2 | no (contract 3.3: never in responses) |
| M8 | Refresh-token array `refresh_tokens` | 02A s60 (K6) | `refreshTokens` (user_model.ts:8, 19) | FIX — DONE in batch 2 | no (contract 3.3) |
| M9 | Create with `new Model(...)` + `save()` | 01B s13; 01C s40; 02A s22 | `Model.create` (user_service.ts:62; reviews_controller.ts:141; base_controller.ts:81) | FIX — DONE in batch 2 | no |
| M10 | Mongoose CRUD helpers, query builder, async/await | 01B s13-17, s35-36 | throughout | MATCH | no |
| M11 | `Model.remove()` in test cleanup | 02A s16, s48, s53 | `deleteMany` | KEEP (b): Mongoose 7+ removed `Model.remove`; 02B s16/s20 use `deleteMany()` anyway | no |
| M12 | `timestamps: true` instead of a hand-written `date` field | 01B s8 (Mongoose docs example) | review_model.ts:27 etc. | MATCH (a feature example, not a rule) | no |

### 2.8 Auth

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| U1 | Register steps: read `req.body.email`/`password` → null → `sendError`; `User.findOne({ email })` → exists → `sendError(res, 'user already registered')`; `const salt = await bcrypt.genSalt(10); const encryptedPassword = await bcrypt.hash(password, salt);` → `new User({...}).save()` → `res.status(200).send(newUser)` | 02A s20-23 | zod validation; no lookup; `bcrypt.hash(password, config.BCRYPT_ROUNDS)`; `UserModel.create`; 11000 → 409; 201 `UserDto` (user_service.ts:44-65; auth_controller.ts:180-182) | FIX: add the lookup; `genSalt(10)`; new + save; 200; duplicate → 400. KEEP the 11000 catch as a race backstop (now 400). — DONE in batch API (story 1.11) | yes |
| U2 | Login steps: null check → `findOne` → `bcrypt.compare` → sign the access and refresh tokens → push onto `user.refresh_tokens` → `user.save()` → `res.status(200).send({ accessToken, refreshToken })`; every failure → `sendError(res, 'bad email or password')` (400) | 02A s25-27, s39 | 401 (auth_controller.ts:140-148); response `{user, accessToken, refreshToken, expiresIn}` (:204-213); decoy hash at load (user_service.ts:31, `hashSync`); atomic `$push`/`$slice` + pruning (user_service.ts:105-125) | FIX — DONE in batch API (story 1.11); the decoy compare against `UNKNOWN_EMAIL_HASH` stays (see `lectures.md`), so an unknown email and a wrong password take the same time | yes |
| U3 | Access token `jwt.sign({ _id: user._id }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: process.env.TOKEN_EXPIRATION })` | 02A s27, s39, s55 (K5, K10) | `jwt.sign({ sub, role }, config.TOKEN_SECRET, { algorithm: 'HS256', expiresIn })` (token_service.ts:17-22) | FIX: payload `{ _id }`, secret name, `process.env`. KEEP (addition): `algorithms: ['HS256']` in verify (blocks `alg: none`). — DONE in batch API (story 1.11) | yes (JWT claims) |
| U4 | Refresh token `jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET)` | 02A s39 | `{ sub }` + `jwtid` + `REFRESH_TOKEN_EXPIRATION` (token_service.ts:29-35) | FIX `sub` → `_id`. KEEP (a) `jwtid`: without it, two tokens issued in the same second are identical and the slide's `indexOf` rotation picks the wrong entry (the brief requires correct operation). KEEP the expiry (02A s36). — DONE in batch API (story 1.11) | yes (claims) |
| U5 | `type TokenInfo = {...}` cast of `jwt.verify`; `getTokenFromRequest(req)` helper | 02A s60 (K10) | none; runtime check of `payload.sub` (token_service.ts:37-50) | FIX: `type TokenInfo = { _id: string }`, `const user = <TokenInfo>jwt.verify(token, secret)`, plus `getTokenFromRequest(req)` that returns `authHeaders && authHeaders.split(' ')[1]` — DONE in batch API (story 1.11) | no |
| U6 | `authenticate` in `common/auth_middleware.ts`: `const authHeaders = req.headers['authorization']; const token = authHeaders && authHeaders.split(' ')[1]; if (token == null) return res.sendStatus(401); jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, user) => { if (err) return res.status(403).send(err.message); req.user = user; next(); });` and `export default authenticate` | 02A s29 | regex `JWT\|Bearer` (auth_middleware.ts:10); 401 JSON for both cases; DB lookup; named export (:16-24) — DONE in batch API (story 1.11) | FIX: header parsing, 401 no token, 403 bad token, default export. KEEP (a) the DB lookup of `role` after verify, so `req.user = { _id, role }`: the permission system needs the role, and the slide payload has only `_id`. | yes (401/403) |
| U7 | Header `Authorization: JWT <token>` | 02A s33, s50, s54 | server accepts `JWT` (auth_middleware.ts:10); tests send `Bearer` (tests/helpers/reviews.ts:13, 8 test files) | MATCH on the server (`split(' ')[1]` accepts any scheme, so Swagger's `Bearer` still works). FIX in the tests (X7). — the tests now send `JWT` (batch API, story 1.11); Swagger documents `JWT` only | no |
| U8 | Refresh: token from the header via `getTokenFromRequest`; verify; `User.findById(user._id)`; not in `refresh_tokens` → set it to `[]`, save, error; sign a new pair; replace at `indexOf`; save; `res.status(200).send({ accessToken, refreshToken })`. Failures → `sendError` (400). | 02A s41, s60 (K7, K8) | body `{refreshToken}` (schemas/auth_schemas.ts:57); atomic pipeline (user_service.ts:141-188); 401; adds `expiresIn` (auth_controller.ts:156-168) | FIX — DONE in batch API (story 1.11); in-place `indexOf` replacement restored in improvement round 1 | yes |
| U9 | Logout: token from the header; verify; `findById`; not stored → clear all, save, 403; else `splice(indexOf(token), 1)`, save, `res.status(200).send()` | 02A s42-43 | body; `$pull` (user_service.ts:137-139); 204; 401 (auth_controller.ts:175-195) | FIX — DONE in batch API (story 1.11) | yes |
| U10 | Rotation, one token per device, reuse clears all | 02A s36-38, s41, s43 | covered (auth-refresh.test.ts, auth-logout.test.ts) | MATCH (concept). Single use under two simultaneous requests is kept by `optimisticConcurrency` and `retryOnVersionError` (story 1.11, `lectures.md`) | no |
| U11 | Cap of 10 tokens and pruning of expired ones | not on slides | user_service.ts:105-125 | KEEP (addition), done on the array before `user.save()` (`pruneRefreshTokens`, story 1.11); drops by oldest `iat`, not by position (improvement round 1) | no |
| U12 | `authorize(...roles)`, `assertOwnerOrAdmin` (now `isOwnerOrAdmin`, a boolean, story 1.11), password rules | not on slides | auth_middleware.ts:30-46; common/password_rules.ts | KEEP (a): permission system and validation | no |

### 2.9 Error handling and status codes

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| E1 | One error helper `sendError(res, msg)` → `res.status(400).send({ status: 'fail', message: msg })` | 02A s21 (K16) | `{ error: { code, message, details? } }` from `AppError` + `errorHandler` (common/errors.ts; middleware/error_handler.ts:105-122) | FIX: `src/common/send_error.ts`, used by every handler, Half B's included — DONE in batch API (story 1.11) | yes |
| E2 | try/catch in each handler; the catch answers | C14 slides | central handler only | FIX. KEEP (addition) a last-resort `errorHandler` + `notFound` in `src/common/` that also answer `{ status: 'fail', message }` (bad JSON bodies, unknown routes). Delete the `AppError` classes. — DONE in batch API (story 1.11) | yes |
| E3 | Create → 201 | 01C s40; 02B s22 | base_controller.ts:82; reviews_controller.ts:82 | MATCH | no |
| E4 | Register → 200 | 02A s22-23, s47 (K19) | 201 (auth_controller.ts:181) | FIX — DONE in batch API (story 1.11) | yes |
| E5 | Failed save or duplicate → 400 | 01C s40; 02A s21 | 409 `CONFLICT` (error_handler.ts:91-93; reviews_controller.ts:149-151; user_service.ts:64-65) | FIX: 400 for a duplicate email, a duplicate review, and Half B's duplicate movie — DONE in batch API (story 1.11) | yes |
| E6 | Login failure → 400 | 02A s26 | 401 | FIX — DONE in batch API (story 1.11) | yes |
| E7 | No token → 401 (`sendStatus`, plain `Unauthorized`); bad or expired token → 403 (`err.message`) | 02A s29, s32 | 401 JSON for both | FIX (U6) — DONE in batch API (story 1.11) | yes |
| E8 | Refresh failure → 400; logout failure → 403; logout success → 200 empty | 02A s43, s60 (K8) | 401 / 401 / 204 | FIX — DONE in batch API (story 1.11) | yes |
| E9 | Not found → 404 | 01B s37, s39, s41 | NotFoundError → 404 | MATCH (status; the body changes with E1) — the body is DONE in batch API (story 1.11) | yes (body) |
| E10 | Bad input → 400 | 01B s31, s42; 02A s21 | zod `validate` → 400 | MATCH (status). KEEP (a) zod validation (the brief requires data validation; the slides' null checks are a subset). — the body is DONE in batch API (story 1.11) | yes (body) |
| E11 | Delete → 204; not owner → 403 | no slide | base_controller.ts:102; assertOwnerOrAdmin | KEEP (addition) | no |

### 2.10 Tests

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| X1 | Jest, ts-jest, supertest | 01C s22; 02B s4 | package.json | MATCH | no |
| X2 | Tests run against the MongoDB in `MONGO_URI` from `.env.test` | 01C s26, s36; 02B s15, s18 | mongodb-memory-server through globalSetup (tests/helpers/global_setup.ts:9-14; jest.config.ts:15-16) | FIX: remove `mongodb-memory-server`, `global_setup.ts`, `global_teardown.ts`; `.env.test` gets `MONGO_URI=mongodb://localhost:27017/movie-reviews-test`. A local MongoDB is needed (01B s2), and Half B's CI must start one. `lectures.md` "kept on purpose" has no brief or tool reason. — DONE in batch 1 | no (contract 3.6) |
| X3 | File head: `import request from "supertest"; import appPromise from "../app"; import mongoose from "mongoose"; import Review from "../models/review_model"; let app: Express;` | 01C s36; 02B s20 | `api()`, `setupTestDb()` from helpers (e.g. reviews-create.test.ts:4-6) | FIX — DONE in batch 4 (story 1.12) | no |
| X4 | `beforeAll(async () => { app = await appPromise; await Review.deleteMany(); ... })` | 01C s36; 02B s16, s20 | db.ts:17-23 (`initApp`, `model.init()`, raw collection clean) | FIX — DONE in batch 4 (story 1.12) | no |
| X5 | `afterAll((done) => { mongoose.connection.close(); done(); })` | 01C s36; 02B s20 (K18) | db.ts:27-30 | FIX — DONE in batch 4 (story 1.12) | no |
| X6 | No `beforeEach` clean: tests in a describe share state (create → get by id → filter → update → delete, reusing `id`). The only `beforeEach` shown is `loginUser()`. | 02B s22-25; 02A s53 | `beforeEach(clearDb)` (db.ts:25); each test builds its own data | FIX — DONE in batch 4 (story 1.12) in the API files; the integration files keep a per-test `deleteMany` (see lectures.md, story 1.12) | no |
| X7 | Resource tests register through `/auth/register` in `beforeAll`, get the token from `loginUser()` in `beforeEach`, keep `userEmail`/`userPassword` constants, and send `.set('Authorization', 'JWT ' + accessToken)` | 02A s47, s49, s52-54 | factories insert users and mint tokens (tests/helpers/factories.ts:21-52); `Bearer` | FIX (`userPassword` must pass the password rules, U12) — DONE in batch 4 (story 1.12) in the API files; `beforeEach(loginUser)` sits inside the chained `describe` | no |
| X8 | `test(...)`, not `it(...)` | every test slide | 568 `it(`/`it.each(`, 0 `test(` in src/tests | FIX — DONE in batch 4 (story 1.12): no `it(` is left | no |
| X9 | `expect(res.statusCode).toEqual(n)`; field checks `expect(res.body.x).toEqual(review.x)`; `toHaveProperty("_id")` | 01C s36; 02A s46-54; 02B s20-24 | `res.status` 132 times, `statusCode` once; `toBe`; `toMatchObject` + zod parse | FIX — DONE in batch 4 (story 1.12) where the object is a supertest response | no |
| X10 | `describe("Review test")` / `describe("Auth Tests")`, `test("review create")` | 01C s36; 02A s16; 02B s20 | route-path describes, requirement-id test names | FIX (low). A requirement id may stay at the end of a name so the README requirement map still works. — DONE in batch 4 (story 1.12) | no |
| X11 | Token tests: authorized `JWT` access; one changed character → not 200; `process.env.TOKEN_EXPIRATION = '3s'`, `jest.setTimeout(30000)`, wait 3 s → refused; refresh with the header → 200 | 02A s50-51, s55; 02B s26 | `config.TOKEN_EXPIRATION = '1s'` + `sleep(2100)` (auth-refresh.test.ts:339-353); no one-character test | FIX (works once tokens read `process.env` at sign time) — DONE in batch 4 (story 1.12) in `auth.test.ts` | no |
| X12 | `GET /` index test → 200, in `auth.test.ts` | 02B s9 | `/health` test only (tests/api/health.test.ts) | FIX — DONE in batch 4 (story 1.12) in `auth.test.ts` | no |
| X13 | `--runInBand`, `--coverage`, `testTimeout`, `coverage/lcov-report/index.html` | 02A s55; 02B s26-27 | package.json:16-17; jest.config.ts:8, 18-19 | MATCH (scripts and config moved, S5/T12) | no |
| X14 | TDD (failing test first) | 02B s2-3; brief | README:239; commits put each test with its code | MATCH (weak). Commit the red test first from now on. | no |
| X15 | Three levels: unit, integration, API | brief | src/tests/unit, integration, api | KEEP (a) (F8) | no |

### 2.11 Git and GitHub

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| G1 | `git init`; `.gitignore` with `node_modules/`; add, commit, push | 01A s50-51 | .gitignore:1; GitHub `origin` | MATCH | no |
| G2 | GitHub flow: branch → commits → PR (merge main into the branch on conflict) → merge | 01A s52 | PRs #2-#11 | MATCH | no |
| G3 | Delete the branch after merge | 01A s52 | 11 `origin/a/*` and 3 local merged branches still exist (`git branch -a`); lectures.md:31 says they are deleted | FIX: `git push origin --delete a/contract a/lecture-layout-jest a/my-reviews-cascade a/readme a/refresh-tokens a/register-login a/reviews-put a/reviews-ratings a/swagger-no-persist a/swagger-ui a/token-profile`; `git branch -d a/refresh-tokens a/reviews-put a/swagger-no-persist`; turn on "Automatically delete head branches" — PARTLY DONE in batch 1: the three local branches are deleted; the remote deletions and the auto-delete setting were refused in the build session (all 11 branches checked: every commit is in `main` by patch), so the owner runs the command above and sets the option | no |
| G4 | All changes go through a branch and PR; commit often | 01A s52; brief | 9 planning commits went straight to `main` (c9d5fe6 … b4d9de1) | FIX (process): no direct commits to `main` | no |

### 2.12 Docs and other

| # | Item | Lecture | Main today | Status | API? |
|---|---|---|---|---|---|
| D1 | Install MongoDB Community locally; view the data in Compass | 01B s2, s33 | README.md:50 leads with Docker; no Compass | FIX: local install first (Docker as an alternative), plus one Compass line. Needed now that tests use a real DB (X2). — DONE in batch 1 | no |
| D2 | Swagger server URL and paths | brief | docs/openapi-document.ts:6 `SERVER_URL = '/api/v1'` | FIX: `/`; paths, schemas and examples follow the API batch — DONE in batch API (story 1.11) | yes |
| D3 | `lectures.md`, README, pair contract, arch spine | n/a | see the false claims in the intro | FIX: rewrite them to this checklist — PARTLY DONE in batch 1: `lectures.md`, README and the pair contract env and tooling parts; the rest follows the other batches — PARTLY DONE in batch 3: README, `lectures.md`, pair contract 4.4 and arch spine AD-11 name the route files and `registerDoc` — DONE for the API in batch API (story 1.11): README, `lectures.md`, pair contract 5.0 and the arch spine | no (contract text) |
| D4 | Node single thread: never block the event loop | 01A s11-15 | `bcrypt.hashSync` at module load (user_service.ts:31) | FIX: goes away with U2 (no decoy hash) — PARTLY DONE in batch 2: `hashSync` is gone, but an unknown email still does one compare against a precomputed bcrypt hash constant (see lectures.md); U2 in the API batch kept it (`lectures.md`) — DONE in batch API (story 1.11) | no |
| D5 | REST + JSON concepts | 01A s26-28 | throughout | MATCH | no |

### Counts

146 rows in total: **MATCH 28**, **FIX 99**, **KEEP 19**. KEEP covers (a) brief, (b) tool version and (addition) cases. A row that is partly MATCH or partly KEEP but also has a FIX part counts as FIX. Examples: T9, R6, U7, A4, F8, S9, U1.

**26 FIX rows change the HTTP API:** F2, A6, R3, R4, R5, R8, R10, C4, C11, C12, C14, U1, U2, U3, U4, U6, U8, U9, E1, E2, E4, E5, E6, E7, E8, D2. Three more rows are KEEP or MATCH but still change the HTTP API: R11 drops `/api/v1/health`, and E9 and E10 change their error body. Another 27 FIX rows change only names that the pair contract pins (marked "no (contract)").

## 3. API changes

The HTTP API was in pair contract v4.1, section 3.1/3.7, and README. Half B has built nothing yet, so its part is a spec change only. **DONE in batch API (story 1.11): H1 to H21 are built and tested, and pair contract v5.0 carries HB1 to HB6 and section 3.3.**

### 3.1 HTTP changes, Half A (owner)

| # | Before | After | Rows |
|---|---|---|---|
| H1 | Every business route under `/api/v1` | No prefix: `/auth/*`, `/reviews*`, `/users/*`, `/movies*` at the root | A6 |
| H2 | `GET /` → 404 | `GET /` → 200 with a short text (`res.send`) | F2, R10 |
| H3 | `GET /health` and `GET /api/v1/health` | `GET /health` only | R11 |
| H4 | `POST /auth/refresh` | `POST /auth/refreshToken` | R8 |
| H5 | Refresh and logout take body `{ "refreshToken": "..." }` | No body; header `Authorization: JWT <refreshToken>` | U8, U9 |
| H6 | `POST /auth/register` → 201 `{ id, name, email, role, createdAt }`; duplicate email → 409 | → 200, the saved user document `{ _id, name, email, role, createdAt, updatedAt, __v }` (no `password`, no `refresh_tokens`); duplicate → 400 | U1, E4, E5, C11 |
| H7 | `POST /auth/login` → 200 `{ user, accessToken, refreshToken, expiresIn }`; bad credentials → 401 | → 200 `{ accessToken, refreshToken }`; bad credentials → 400 `{ status: 'fail', message: 'bad email or password' }` | U2, E6 |
| H8 | `POST /auth/refresh` → 200 `{ accessToken, refreshToken, expiresIn }`; failures → 401 | `POST /auth/refreshToken` → 200 `{ accessToken, refreshToken }`; failures → 400 `{ status: 'fail', message }` | U8, E8 |
| H9 | `POST /auth/logout` → 204; failures → 401 | → 200 with an empty body; failures → 403 | U9, E8 |
| H10 | Protected route: no token → 401 JSON; bad or expired token → 401 JSON | No token → 401 `Unauthorized` (plain text, `sendStatus`); bad or expired token → 403 with the jwt error text | U6, E7 |
| H11 | Access-token claims `{ sub, role, iat, exp }`; refresh `{ sub, jti, iat, exp }` | Access `{ _id, iat, exp }`; refresh `{ _id, jti, iat, exp }` | U3, U4 |
| H12 | `GET /movies/{movieId}/reviews?page&limit` | `GET /reviews?movie=<movieId>` → plain array | R4, R5, C12 |
| H13 | `POST /movies/{movieId}/reviews` body `{ rating, text }` | `POST /reviews` body `{ movie, rating, text }` → 201 | R4 |
| H14 | `GET /users/me/reviews` (token) | `GET /reviews?user=<userId>` (public filter, as `?sender=` on 01B s42) | R4, R5 |
| H15 | `GET/PUT/DELETE /api/v1/reviews/{id}` | `GET/PUT/DELETE /reviews/:id` (same verbs and rules) | A6, R3 |
| H16 | Review body `{ id, movieId, user: { id, name }, rating, text, createdAt, updatedAt }` | Stored document `{ _id, movie, user, rating, text, createdAt, updatedAt, __v }` (`movie` and `user` are id strings) | C11 |
| H17 | Duplicate review → 409 | 400 | E5 |
| H18 | `GET /users/me` → `UserDto` with `id` | The user document with `_id` (no password or tokens) | C11 |
| H19 | Lists `{ data, meta: { page, limit, total, totalPages } }`, `page`/`limit` params | Plain JSON array; no paging params | C12 |
| H20 | Error body `{ error: { code, message, details? } }`; codes `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_ERROR` | `{ status: 'fail', message }` (no codes, no details); statuses as above (400/401/403/404; no 409; handler errors 400) | E1, E2 |
| H21 | OpenAPI server URL `/api/v1` | `/`; every path, schema and example updated | D2 |

### 3.2 HTTP changes, Half B (partner; spec only)

| # | Before (contract v4.1) | After |
|---|---|---|
| HB1 | `GET/POST /api/v1/movies`, `GET/PUT/DELETE /api/v1/movies/{id}` | `/movies`, `/movies/:id` on `movie_route.ts` mounted at `/movies` |
| HB2 | `GET /movies` returns a `Page<MovieDto>` with paging | Plain array; search and filters as query params (`?genre=&year=&title=` style, like 01B s42) |
| HB3 | `MovieDto` `{ id, ..., rating: { average, count }, createdBy: { id, name } \| null }` | Stored document `{ _id, title, releaseYear, genres, director, actors, description, createdBy, ratingCount, ratingSum, averageRating, createdAt, updatedAt, __v }`. The brief's "number of reviews" is `ratingCount`. |
| HB4 | Duplicate movie → 409 | 400 `{ status: 'fail', message }` |
| HB5 | `GET /api/v1/users`, `PUT /api/v1/users/{id}/role`, `DELETE /api/v1/users/{id}` (admin_routes.ts) | `GET /users`, `PUT /users/:id/role`, `DELETE /users/:id` in `user_route.ts` (mounted at `/users`); list → plain array of user documents |
| HB6 | Errors `{ error: { code, ... } }`; 401 for a bad token | `sendError`; 401/403 as in H10 (comes from Half A's `authenticate`) |

### 3.3 Pair-contract changes without an HTTP change (both halves must agree)

- **File names:** `*_route.ts`, `review_controller.ts`, `user_controller.ts`, Half B's `movie_controller.ts`. `admin_routes.ts` is dropped; Half B's admin user lines go into `user_route.ts`/`user_controller.ts`, so the file ownership table changes.
- **Exports:** route files `export = router`. Controllers default-export an instance. `base_controller.ts` default-exports `createController` and keeps `export class BaseController`. Models default-export `Review`/`User`/`Movie` with interfaces `IReview`/`IUser`/`IMovie`; `movieSchema` is no longer exported. The app module exports the promise (`appPromise`); `initApp`/`createApp`/`API_PREFIX` are removed.
- **BaseController:** the constructor is `(model)` only; `notFoundMessage` becomes a field; `create` becomes `post`; handlers read `req.body`/`req.params`/`req.query`; `req.validated` is removed.
- **Middleware:** `src/middleware/` → `src/common/`. `authenticate` becomes the default export of `src/common/auth_middleware.ts`. `req.user` becomes `{ _id, role }` instead of `{ id, role }`.
- **Routes:** `defineRoute` is replaced by explicit `router.<verb>` lines plus a doc-only registration call.
- **Env:** `MONGO_URI` (was `MONGODB_URI`) and `ACCESS_TOKEN_SECRET` (was `TOKEN_SECRET`); `BCRYPT_ROUNDS` and the `config` module are removed. `.env.test` + root `jest.setup.ts` replace `.testenv` + `env_setup.ts`.
- **User fields:** `password` (was `passwordHash`), `refresh_tokens` (was `refreshTokens`); both stay `select: false`.
- **Tests:** helpers `setupTestDb`, `api`, `createUser`, `loginAs`, `bearer`, `insertMovie` and the in-memory MongoDB are removed. Test files are flat `src/tests/<resource>.test.ts`; Half B writes `src/tests/movie.test.ts`. Tests need a local MongoDB, and CI must start one.
- **`seed`:** the script line and the tsconfig include are removed until Half B's seed PR.

## 4. Work plan

Order: Batch 1 → Batch 2 → Batch 3 → **Batch API** → Batch 4. Each batch touches files the previous one changed, so they run one after another. Batch 4 (the test rewrite) is code-only, but it should run after Batch API so the API test files are written once, against the final API. Until then, the existing tests are kept green in each batch with the minimum edits (imports, names, env).

Each batch ends with `npm run lint`, `npm test` (local MongoDB running) and a README/`lectures.md` touch-up for what it changed. Every batch is one branch and one PR, deleted after merge (G3).

### Batch 1: tooling, config, env (no API change) — DONE (story 1.8)

Done as listed, except G3: the three local branches are deleted, but the 11 remote branches and the auto-delete setting are left for the owner (refused in the build session). Deviations, each in `lectures.md`: `tsconfig.json` also keeps `lib`, `types`, `rootDir` and `ts-node.files` (needed by `tsc` and nodemon under TypeScript 6); `author` is `amithevion` only; the `test_*` scripts were added now.

Files: `package.json`, `package-lock.json`, `tsconfig.json`, delete `tsconfig.build.json`, `eslint.config.mjs`, `jest.config.ts`, new `jest.setup.ts`, `.testenv` → `.env.test`, `.env.example`, delete `src/config/env.ts`, delete `src/tests/helpers/env_setup.ts`, `global_setup.ts`, `global_teardown.ts`, plus every file that imported `config` (`src/app.ts`, `src/server.ts`, `src/services/token_service.ts`, `src/services/user_service.ts`, `src/controllers/auth_controller.ts`, `src/middleware/error_handler.ts`, tests that set `config.*`). Also `README.md` (env table, MongoDB install + Compass) and `lectures.md`.

- `package.json`:
  - Add `"main": "dist/src/server.js"`, `"author": "<partner A>, <partner B>"`, `"license": "ISC"`.
  - Scripts, exactly:
    - `"devstart": "nodemon ./src/server.ts"`
    - `"start": "tsc && node dist/src/server.js"`
    - `"lint": "eslint ."`
    - `"format": "prettier --write ."`
    - `"typecheck": "tsc --noEmit"`
    - `"test": "tsc && jest --detectOpenHandles --coverage --forceExit --runInBand"`
    - `"test_auth": "tsc && jest ./src/tests/auth.test.ts --detectOpenHandles --forceExit"`
    - `"test_review": "tsc && jest ./src/tests/review.test.ts --detectOpenHandles --forceExit"`
    - `"test_user": "tsc && jest ./src/tests/user.test.ts --detectOpenHandles --forceExit"`
    - Delete `build`, `test:coverage` and `seed`. **`seed` points at the missing `scripts/seed.ts`; Half B adds the line back with the file.**
  - Dependencies: add `body-parser`. devDependencies: add `@types/body-parser` and `globals`; remove `mongodb-memory-server`.
  - The `test_*` scripts point at files created in Batch 4; until then they fail with "no tests found". Add them in Batch 4 if a broken script in between is not acceptable.
- `tsconfig.json`: `compilerOptions` = `module: "commonjs"`, `esModuleInterop: true`, `target: "es6"`, `sourceMap: true`, `outDir: "dist"`, `strict: true`, `rootDir: "."`, plus `lib: ["ES2023"]` and `types` only if `tsc` fails without them. No `moduleResolution` (TS 6). `"include": ["src"]`. Keep `"ts-node": { "files": true }` only if nodemon needs it for `src/common/express.d.ts`. Record every kept extra in `lectures.md`.
- `eslint.config.mjs`: delete the `consistent-type-imports` rule; add `import globals from 'globals'` and `languageOptions: { globals: globals.node }`.
- `jest.config.ts`:
  ```ts
  /** @type {import('ts-jest').JestConfigWithTsJest} */
  export default {
    preset: "ts-jest",
    testEnvironment: "node",
    roots: ["<rootDir>/src/"],
    setupFiles: ["./jest.setup.ts"],
    testMatch: ["**/?(*.)+(spec|test).ts"],
    testTimeout: 10000,
  };
  ```
- `jest.setup.ts`: `import dotenv from "dotenv"; dotenv.config({ path: ".env.test" });`
- `.env.test`: `PORT=3001`, `MONGO_URI=mongodb://localhost:27017/movie-reviews-test`, `ACCESS_TOKEN_SECRET=<hex>`, `REFRESH_TOKEN_SECRET=<hex>`, `TOKEN_EXPIRATION=15m`, `REFRESH_TOKEN_EXPIRATION=7d`.
- `.env.example`: `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `PORT=3000`, `TOKEN_EXPIRATION=15m`, `REFRESH_TOKEN_EXPIRATION=7d`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`. Delete `BCRYPT_ROUNDS` and `NODE_ENV`.
- Replace every `config.X` read with `process.env.X` at the point of use (token signing reads `process.env.TOKEN_EXPIRATION` at call time). `bcrypt.genSalt(10)` + `bcrypt.hash(password, salt)`.
- Until Batch 4, `src/tests/helpers/db.ts` connects through the app to `MONGO_URI` (no in-memory server); keep `beforeEach(clearDb)` there for now.
- Git: delete the merged branches (G3 command) and turn on auto-delete. Fix `lectures.md` (false claims, new decisions).

### Batch 2: models, controllers, middleware folder, app and server (no API change) — DONE (story 1.9)

Files: `src/models/review_model.ts`, `user_model.ts`, `movie_model.ts`; `src/controllers/base_controller.ts`, `reviews_controller.ts` → `review_controller.ts`, `users_controller.ts` → `user_controller.ts`, `auth_controller.ts`, `health_controller.ts`; `src/middleware/*` → `src/common/auth_middleware.ts`, `src/common/error_handler.ts`, `src/common/not_found.ts`, `src/common/validate.ts`; delete `src/db/connect.ts`; `src/app.ts`; `src/server.ts`; `src/services/user_service.ts`, `review_service.ts`, `register_ports.ts`; `src/common/express.d.ts`; imports in `src/routes/*`, `src/docs/*` and tests; `layering.test.ts`/`readme-map.test.ts` path lists.

- **Models** (same pattern ×3): `import mongoose from "mongoose"; export interface IReview { movie: mongoose.Types.ObjectId; user: ...; rating: number; text: string; ... } const reviewSchema = new mongoose.Schema<IReview>({...}, { timestamps: true }); reviewSchema.index(...); const Review = mongoose.model<IReview>("Review", reviewSchema); export default Review;`. Do the same for `IUser`/`User` (fields `password`, `refresh_tokens`, both `select: false`) and `IMovie`/`Movie`. Tests that need a schema use `Movie.schema`.
- **base_controller.ts**:
  - `import { Request, Response } from "express"; import { Model } from "mongoose";`
  - `export class BaseController<T> { model: Model<T>; notFoundMessage = "Not found"; constructor(model: Model<T>) { this.model = model; } ... }`
  - Rename `create` to `async post(req: Request, res: Response)` with `console.log(req.body); const obj = new this.model(req.body); try { const savedObj = await obj.save(); res.status(201).json(<dto for now>); } catch (error) { console.log(error); ... }`.
  - Add `const createController = <T>(model: Model<T>) => new BaseController<T>(model); export default createController;`.
  - Handlers read `req.params.id`/`req.body`/`req.query`.
  - Keep the DTO/paging output and error throwing until Batch API, so the HTTP API does not change yet.
- **review_controller.ts**: `class ReviewController extends BaseController<IReview> { ... }`, overriding `post` (was `create`), then `const reviewController = new ReviewController(); export default reviewController;`. Same for `user_controller.ts` / `userController`. All handlers are `(req: Request, res: Response)`.
- **auth_controller.ts**: plain functions `const register = async (req: Request, res: Response) => {...}`, likewise `login`, `logout`, `refresh`, then `export default { register, login, logout, refresh };`. Add `console.log('register')` etc. at the top of each. Still body-based for now.
- **common/**: `auth_middleware.ts` (`export default authenticate`, plus named `authorize`, `assertOwnerOrAdmin`); `validate.ts` writes the parsed `body`/`params` back to `req.body`/`req.params` and defines `req.query` with `Object.defineProperty`; `error_handler.ts`, `not_found.ts` moved as they are.
- **app.ts**:
  ```ts
  import dotenv from "dotenv"; dotenv.config();
  import express, { Express } from "express"; import mongoose from "mongoose"; import bodyParser from "body-parser"; ...
  const promise = new Promise<Express>((resolve, reject) => {
    const db = mongoose.connection;
    db.on("error", (error) => console.log(error));
    db.once("open", () => console.log("Connected to Database"));
    mongoose.connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } }).then(() => {
      console.log("pass mongo connect");
      registerHalfAPorts();
      const app = express();
      app.use(helmet()); app.use(cors()); app.use(morgan("dev"));
      app.use(bodyParser.json());
      app.use(bodyParser.urlencoded({ extended: true }));
      // routers: unchanged mounts until Batch API
      resolve(app);
    }).catch((err) => { console.log(err); });
  });
  export = promise;
  ```
  Notes: `reject` is unused, as on the slide. Do not log through morgan when `NODE_ENV === 'test'`.
- **server.ts**:
  ```ts
  import appPromise from "./app";
  const port = process.env.PORT || 3000;
  appPromise.then((app) => { app.listen(port, () => { console.log(`Example app listening at http://localhost:${port}`); }); });
  ```
- **services**: `new User({...}).save()` instead of `create`; delete the `hashSync` decoy; the `password`/`refresh_tokens` field renames.

### Batch 3: route files and Swagger registration (no API change) — DONE (story 1.10)

Done as listed. Deviations, each in `lectures.md` ("Kept deviations (story 1.10)"): `app.ts` does not import `indexRouter` (an unused import fails lint, and mounting is the API batch); the route paths stay absolute and mounted at `/api/v1` (R3 is the API batch); `validate(...)` sits between `authenticate` and the handler; the `GET /` router is tested on its own app. The generated OpenAPI document is byte-for-byte the same as before.

Files: `src/routes/auth_routes.ts` → `auth_route.ts`, `reviews_routes.ts` → `review_route.ts`, `users_routes.ts` → `user_route.ts`, `health_routes.ts` → `health_route.ts`, `docs_routes.ts` → `docs_route.ts`, `movies_routes.ts` → `movie_route.ts` (empty, Half B), delete `admin_routes.ts`, new `src/routes/index.ts`; `src/common/define_route.ts` → a doc-only `src/common/register_doc.ts`; `src/docs/route-parity.ts`, `openapi-document.ts`; `src/app.ts` (imports); docs-parity tests.

- Each route file:
  ```ts
  import express from "express";
  const router = express.Router();
  import reviewController from "../controllers/review_controller";
  import authenticate from "../common/auth_middleware";
  router.get("/movies/:movieId/reviews", validate(...), reviewController.list.bind(reviewController)); // current paths kept until Batch API
  ...
  export = router;
  ```
  Next to each line, `registerDoc({ method: 'get', path: '/movies/{movieId}/reviews', summary, tags, request, responses, auth })` registers only the OpenAPI operation. The `HttpMethod` type has no `'patch'`.
- `src/routes/index.ts`: `import express from "express"; const router = express.Router(); router.get("/", (req, res) => { res.send("Movie Reviews API"); }); export = router;`. Mounting it is part of Batch API, because it changes `GET /`.
- `app.ts` imports: `import authRoute from "./routes/auth_route"; import reviewRoute from "./routes/review_route"; import userRoute from "./routes/user_route"; import movieRoute from "./routes/movie_route"; import healthRoute from "./routes/health_route"; import docsRoute from "./routes/docs_route"; import indexRouter from "./routes/index";`.

### Batch API: every HTTP change (H1-H21; Half A builds, Half B's spec is updated) — DONE (story 1.11)

Files: `src/app.ts`, all `src/routes/*_route.ts`, `src/routes/index.ts`, all controllers, `src/common/*` (new `send_error.ts`; `auth_middleware.ts`; `error_handler.ts`; `not_found.ts`; `validate.ts`; delete `errors.ts`, `paging.ts`, `messages.ts` where unused), `src/services/token_service.ts`, `user_service.ts`, `review_service.ts`, `src/schemas/*`, `src/contracts/dto.ts`, `schemas.ts`, `src/docs/*` (SERVER_URL `/`), the existing tests (status codes, paths, bodies), `README.md` (API, demo script), pair contract (sections 1, 3.1-3.7 → version 5.0), `request.rest` (new, root).

1. **Mounts:** `app.use("/", indexRouter); app.use("/auth", authRoute); app.use("/reviews", reviewRoute); app.use("/users", userRoute); app.use("/movies", movieRoute); app.use(healthRoute); app.use(docsRoute);` then `notFound`, `errorHandler`. Each `app.use` sits next to its import line.
2. **Paths:**
   - `auth_route.ts`: `/register`, `/login`, `/logout`, `/refreshToken` → `auth.register`, `auth.login`, `auth.logout`, `auth.refresh`.
   - `review_route.ts`: `router.get("/", reviewController.getAll.bind(...))` (filter `?movie=`/`?user=` through `listFilter(req)`); `router.post("/", authenticate, validate(...), reviewController.post.bind(...))`; `router.get("/:id", ...)`; `router.put("/:id", authenticate, ...)`; `router.delete("/:id", authenticate, ...)`.
   - `user_route.ts`: `router.get("/me", authenticate, userController.me.bind(...))`.
   - `health_route.ts`: `/health`.
3. **`sendError`:** `src/common/send_error.ts`: `export const sendError = (res: Response, message: string, status = 400) => res.status(status).send({ status: 'fail', message });`. The slide's helper is always 400; the optional status only serves 403/404. Every handler is `try { ... } catch (err) { sendError(res, (err as Error).message); }`. The last-resort `errorHandler`/`notFound` answer with the same shape. Delete `AppError` and its subclasses.
4. **Statuses:**
   - register 200; login 200; create 201; delete 204; not found 404; not owner 403.
   - Duplicate email, review or movie → 400; login failure → 400 'bad email or password'.
   - No token → `res.sendStatus(401)`; bad token → `res.status(403).send(err.message)`.
   - Refresh failures → 400; logout success `res.status(200).send()`; logout failures → 403.
5. **Tokens:**
   - `jwt.sign({ _id: user._id }, process.env.ACCESS_TOKEN_SECRET as string, { expiresIn: process.env.TOKEN_EXPIRATION })`.
   - `jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, { expiresIn: process.env.REFRESH_TOKEN_EXPIRATION, jwtid: randomUUID() })`.
   - `type TokenInfo = { _id: string }`; `getTokenFromRequest(req)`.
   - `authenticate` as on 02A s29, then the DB lookup of `role` → `req.user = { _id, role }`.
   - Login, refresh and logout follow 02A s27, s39, s41, s43 and s60 with `findById`, `includes`, `indexOf`, `splice` and `save()`; trim to 10 before `save()` (U11).
6. **Bodies:** controllers send the documents (`res.status(201).json(savedObj)`). Strip `password`/`refresh_tokens` from a freshly saved user (`const { password, refresh_tokens, ...rest } = savedUser.toObject()`). Lists send arrays. Delete `toDto`, `toReviewDto`, `toUserDto`, paging, the `Page` and `*Dto` types and their zod schemas; the OpenAPI schemas describe the documents instead.
7. **Review create:** body `{ movie, rating, text }`; `user` is set from `req.user._id` (KEEP (a): the author comes from the token, not the body). The movie-exists check and rating totals stay in the service.
8. **Docs:** `SERVER_URL = '/'`; regenerate examples; README demo script; `request.rest` with one `###` block per route (`POST http://localhost:3000/auth/register` ..., `POST http://localhost:3000/auth/refreshToken` with `Authorization: JWT <refreshToken>` ...).
9. **Pair contract v5.0:** sections 3.1-3.7 per §3 of this file; Half B approves the PR before merge.

### Batch 4: test restructure (no API change; run after Batch API) — DONE (story 1.12)

Files: delete `src/tests/api/*` and `src/tests/helpers/*`. New `src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts`, `docs.test.ts`. Rename `src/tests/unit/*.test.ts` and `src/tests/integration/*.test.ts` to snake_case after the module under test (e.g. `unit/token_service.test.ts`, `unit/auth_schemas.test.ts`, `integration/base_controller.test.ts`, `integration/review_service.test.ts`, `integration/user_model.test.ts`). Also `README.md` (testing table, requirement map), `readme-map.test.ts`, and the `test_*` scripts if not added in Batch 1.

Every API test file follows this skeleton:
```ts
import request from "supertest";
import appPromise from "../app";
import mongoose from "mongoose";
import { Express } from "express";
import Review from "../models/review_model";
import User from "../models/user_model";

const userEmail = "test@test.com";
const userPassword = "Secret123";   // must pass the password rules
let app: Express;
let accessToken = "";
let id = "";

beforeAll(async () => {
  app = await appPromise;
  await Review.deleteMany();
  await User.deleteMany();
  await request(app).post("/auth/register").send({ name: "Test", email: userEmail, password: userPassword });
});

async function loginUser() {
  const response = await request(app).post("/auth/login").send({ email: userEmail, password: userPassword });
  accessToken = response.body.accessToken;
}
beforeEach(async () => { await loginUser(); });

afterAll((done) => { mongoose.connection.close(); done(); });

describe("Review test", () => {
  const review = { rating: 4, text: "Great" };
  test("review create", async () => {
    const res = await request(app).post("/reviews").set("Authorization", "JWT " + accessToken).send({ ...review, movie: movieId });
    expect(res.statusCode).toEqual(201);
    expect(res.body).toHaveProperty("_id");
    id = res.body._id;
    expect(res.body.rating).toEqual(review.rating);
  });
  test("review get by id", ...);
  test("review get by movie", ...);   // GET /reviews?movie=<id> → res.body[0]
  test("review update", ...);
  test("review delete", ...);
});
```
Rules for the rewrite:
- `test(` only, never `it(`; `res.statusCode` with `toEqual`.
- No `beforeEach` DB clean: tests in a describe run in order and share `id`.
- A test that needs its own data (e.g. 403 for another user) registers a second user in that describe's `beforeAll`.
- `auth.test.ts` also holds:
  - `GET /` → 200 (02B s9);
  - register (200) and login (200, tokens not null);
  - authorized `JWT` access and a one-character-tampered token → not 200 (02A s50);
  - the timeout test: `jest.setTimeout(30000)`, `process.env.TOKEN_EXPIRATION = '3s'`, log in, wait 3 s, → 403;
  - `POST /auth/refreshToken` with `Authorization: JWT <refreshToken>` → 200, then reuse → 400;
  - logout → 200.
- Unit and integration tests keep their content, adjusted for the renames and the new exports. Those that need the DB use the same `appPromise`/`afterAll((done) => ...)` hooks.
- Half B writes `src/tests/movie.test.ts` to the same skeleton.

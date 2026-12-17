---
title: "Course lectures — methods this project follows"
status: final
created: 2026-12-17
updated: 2026-12-17
sources:
  - "Lecture 01 A — introduction, node setup (Google Slides, shared by Amit)"
  - "Lecture 01 B — MongoDB"
  - "Lecture 01 C — Migration to TypeScript"
  - "Lecture 02 A — Authorization"
  - "Lecture 02 B — Unit testing"
  - "_bmad-output/initiative-movie-reviews-api/lectures-checklist.md — the slide-by-slide audit of the five decks"
---

# Course lectures — methods this project follows

Amit asked that the project follow the definitions, methods, names and code patterns of the five lecture decks strictly, and chose to change the HTTP API too. This file records what the decks teach that bears on the code, and what the project does about each point. The audit with every row, slide number and status is [lectures-checklist.md](lectures-checklist.md); where this file and the checklist differ, the checklist wins, and this file is corrected.

**Conflict rule.** The decks are taught in the order 01A, 01B, 01C, 02A, 02B. When two decks show the same thing differently, the later deck wins; inside one deck, the later slide wins. **Translation rule.** The project is TypeScript: where a deck shows JavaScript, its names, structure and order are kept, written in the TypeScript form that 01C teaches (`import`, `export default` or `export =`, `.ts` file names).

The work is done in batches (checklist section 4). Batch 1 (story 1.8) is done: tooling, config and env. The other rows below say which batch changes them; until a batch lands, the code differs from the lecture on that row.

## Topics

| Topic | What the lectures teach | Project decision |
|---|---|---|
| REST | CRUD over HTTP: Create = POST, Read = GET, Update = PUT, Delete = DELETE; JSON bodies; URL params, path params and POST body | Update routes use PUT (story 3.3; Half B: movies and roles). The HTTP changes (no `/api/v1` prefix, plain arrays, `{ status: 'fail', message }` errors and more) come in the API batch |
| Server architecture | `app` is the entry point and builds the server; `routes` handle URL routing with `express.Router` per resource; `controllers` handle requests and responses; `models` hold Mongoose schemas | Lecture layout `src/routes/`, `src/controllers/`, `src/models/` (story 1.5). File and export names (`*_route.ts`, `*_controller.ts`, default exports, `src/common/`) come in Batches 2 and 3 |
| Generic controller | A `BaseController` class with the Mongoose model as a member gives CRUD to every resource; custom controllers inherit and override; bind methods when passing them to routes | `BaseController` in `src/controllers/` (story 1.5); its `post` method and `createController` come in Batch 2 |
| App and server split | `server` listens; `app` exports a Promise that resolves after MongoDB connects, imported as `appPromise`, so tests and server wait for the DB | Today `initApp()` (story 1.5). No deck uses the name `initApp`; Batch 2 replaces it with the exported promise |
| Mongoose | Schema, model, validation, query builder, hooks; `deleteOne`, `deleteMany`, `findOneAndUpdate`; async/await | Already used. `Model.remove()` (02A) no longer exists in Mongoose 7+, so tests use `deleteMany()`, as 02B does |
| TypeScript | `tsconfig.json` with `module: commonjs`, `target: es6`, `esModuleInterop`, `sourceMap`, `outDir: dist`, `strict`; plain `tsc`; ESLint; nodemon with ts-node; `@types` packages | The lecture options, one `tsconfig.json` (story 1.8; see Kept deviations) |
| Environment | `.env` for settings and secrets, read with `dotenv.config()` and `process.env.X` where used; secrets generated with `openssl rand -hex 64`; names `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `TOKEN_EXPIRATION`; `bcrypt.genSalt(10)` | Exactly that (story 1.8). No config module. The test env file is `.env.test`, loaded by the root `jest.setup.ts` (02B s15 beats the `.testenv` of 02A s56) |
| Testing | Jest with `ts-jest` and `supertest`; `*.test.ts`; `--runInBand`, `--coverage`, `--detectOpenHandles --forceExit` in the `test` script; `testTimeout`; clean the DB before and after tests; TDD | The `test` script and `jest.config.ts` as the decks show (story 1.8). Tests run against the local MongoDB in `MONGO_URI` (`movie-reviews-test`), not an in-memory one. Test file names, `test(`, shared state and the removal of the helpers come in Batch 4 |
| JWT | Header, payload and signature; signed with a server secret; the server verifies by recomputing the signature; access token sent in the Authorization header (`JWT <token>` in the lecture tests) | `authenticate` accepts `JWT` and `Bearer` (story 1.6). Token claims `{ _id }` and the 401/403 split come in the API batch |
| Register | Validate input, check the user is not registered, hash the password with `bcrypt`, save, return the user | Register returns the user; `bcrypt` replaces `bcryptjs` (story 1.6); `genSalt(10)` (story 1.8). Status 200 and 400 on a duplicate come in the API batch |
| Login | Validate input, find the user, compare the password, generate and return tokens | Login returns `accessToken` and `refreshToken` (story 1.6) |
| Refresh tokens | Short-lived access tokens; refresh token gets a new pair; refresh tokens are single use (rotation) and stored on the user as an array (multiple devices); reuse of an old refresh token invalidates all of the user's refresh tokens; logout invalidates the given refresh token | `POST /auth/refresh`, `POST /auth/logout` (story 1.6). Path `/auth/refreshToken` and the header form come in the API batch |
| Git | GitHub flow: branch, commits, pull request (merge main into the branch on conflict), merge, delete the branch | The merged local `a/*` branches were deleted (story 1.8). The 11 remote `a/*` branches of PRs #1 to #11 are still to be deleted by the owner, and "Automatically delete head branches" is still to be turned on in the repository settings: the build session was not allowed to do either. Every commit of those branches is in `main` by patch (`git cherry`) |

## Conflicts settled

The decks disagree in a few places. The checklist settles each one (K1 to K19). The ones that bear on tooling and env:

| Thing | Decision |
|---|---|
| Test env file (K1) | `.env.test` and a root `jest.setup.ts` in `setupFiles` (02B s15), not the `NODE_ENV` block with `.testenv` (02A s56) |
| Mongo URL variable (K4) | `MONGO_URI` (02B s18), not `DATABASE_URL` |
| Access-token expiry variable (K5) | `TOKEN_EXPIRATION` (02A s55, 02B s26); the secret is `ACCESS_TOKEN_SECRET` |
| `test` script (K12) | `tsc && jest --detectOpenHandles --coverage --forceExit --runInBand` |
| `jest` config file (K13) | `jest.config.ts` with the 02B s15 content |
| `start` script (K14) | `tsc && node dist/src/server.js` (01C s37) |

## Kept deviations (story 1.8)

Each is a place where a tool version or the brief forces a difference from the slide. Everything else in the tooling follows the slides.

| Item | Slide | Project | Why |
|---|---|---|---|
| `lint` script | `eslint . --ext .ts` | `eslint .` | ESLint 10 uses the flat config, which has no `--ext`; `eslint.config.mjs` selects `**/*.ts` |
| `moduleResolution` | `node` | not set | TypeScript 6 rejects `node` (TS5107), and `node16` is invalid with `module: commonjs` |
| `rootDir` | not shown | `"."` | TypeScript 6 needs it with `outDir` (TS5011); `"."` gives `dist/src/server.js`, as in 01C s37 |
| `lib` | `["es2015"]`, placed outside `compilerOptions`, so tsc ignored it | `["ES2023"]` | The code and tests use `Error` `cause` (ES2022) and other newer features; `tsc` fails without it |
| `types` | none | `["node", "jest"]` | TypeScript 6 no longer includes every `@types` package by default, so `describe`, `expect` and Node's types need it |
| `ts-node` | none | `{ "files": true }` | nodemon runs `ts-node`, which skips `src/common/express.d.ts` (the `req.user` type) without it |
| `jest.config.ts` type | `InitialOptionsTsJest` | JSDoc `@type {import('ts-jest').JestConfigWithTsJest}` | ts-jest 29 no longer exports `InitialOptionsTsJest` |
| `@types/express` version | 4.17.1 | 5.x | `npm install express` installs Express 5, and the types must match the installed major |
| Connect options | `useNewUrlParser`, `useUnifiedTopology` | not passed; `runtimeAdapters: { os }` | Mongoose 9 has no such options; the driver's dynamic `import('os')` fails inside Jest's sandbox |
| `Model.remove()` | used in cleanup | `deleteMany()` | Removed in Mongoose 7 |
| `test_auth`, `test_review`, `test_user` scripts | one-file test scripts (01C s37) | added now | Their files (`src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts`) arrive in Batch 4, so the scripts report "no tests found" until then |
| `body-parser` | `bodyParser.json()` in the app file (02B s18) | dependency added | `app.ts` starts using it in Batch 2 |
| `dotenv.config()` | `dotenv.config()` and `dotenv.config({ path: ".env.test" })` | the same calls with `quiet: true` | dotenv 17 and later print an "injected env" line on every call, which fills the test output |
| `author` in `package.json` | both partners' names | `amithevion` | The partner's name is not recorded in the repository; add it |
| `seed` script and `scripts` include | not a lecture point | removed | `scripts/seed.ts` does not exist; Half B adds the file, the script line and the include together |
| Parallel test files | not discussed | `--runInBand` only in the `test` script | `jest.config.ts` has only the six lecture keys, so `npx jest` alone would run files in parallel against the one database |

## Kept on purpose, because the brief or a tool requires it

- Services hold shared logic such as rating totals, under the controllers (the brief asks for separation of responsibilities).
- Validation with zod, helmet, morgan, Swagger at `/api-docs`, `/health` and `GET /users/me` stay: no slide shows where they go, and the brief asks for them or they replace nothing.
- Unit, integration and API test folders stay (the brief requires the three levels); their files are renamed in Batch 4.
- A DB lookup of the user's role in `authenticate`, `jwtid` in refresh tokens, `algorithms: ['HS256']` in token verification, the 10-token cap and the user's `password` and `refresh_tokens` never leaving the API: the permission system needs them, and the brief requires correct operation.

The earlier line in this file that kept 201 for register, and the `mongodb-memory-server` choice, were not backed by the brief or a tool and are dropped: register answers 200 (K19) in the API batch, and tests use a real local MongoDB (story 1.8).

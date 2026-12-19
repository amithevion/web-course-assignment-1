---
title: "Course lectures — methods this project follows"
status: final
created: 2026-12-17
updated: 2026-12-19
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

The work is done in batches (checklist section 4). Batches 1 (story 1.8: tooling, config and env), 2 (story 1.9: models, controllers, middleware folder, app and server), 3 (story 1.10: route files and Swagger registration) and the API batch (story 1.11: every HTTP change, H1 to H21) are done. Batch 4 (the test restructure) is still to do; the rows below that mention tests say so.

## Topics

| Topic | What the lectures teach | Project decision |
|---|---|---|
| REST | CRUD over HTTP: Create = POST, Read = GET, Update = PUT, Delete = DELETE; JSON bodies; URL params, path params and POST body | Update routes use PUT (story 3.3; Half B: movies and roles). The HTTP API is the slides' (story 1.11): no `/api/v1` prefix, stored documents, plain arrays, `{ status: 'fail', message }` errors, refresh token in the header |
| Server architecture | `app` is the entry point and builds the server; `routes` handle URL routing with `express.Router` per resource; `controllers` handle requests and responses; `models` hold Mongoose schemas | Lecture layout `src/routes/`, `src/controllers/`, `src/models/` (story 1.5). Models, controllers (`*_controller.ts`, default exports) and the middleware in `src/common/` follow the decks (story 1.9); the route files are `*_route.ts`, each `const router = express.Router()` ending in `export = router`, with one direct `router.<verb>(...)` line per route (story 1.10), mounted in `src/app.ts` at `/`, `/auth`, `/reviews`, `/users` and `/movies` with relative paths (`/login`, `/:id`; story 1.11), and `src/routes/index.ts` answers `GET /` |
| Generic controller | A `BaseController` class with the Mongoose model as a member gives CRUD to every resource; custom controllers inherit and override; bind methods when passing them to routes | `BaseController` in `src/controllers/` with `post` and the `createController` default export (story 1.9). `ReviewController` and `UserController` extend it and are default-exported as `reviewController` and `userController`; the auth controller is four plain functions (`register`, `login`, `logout`, `refresh`). Every handler catches its own errors and answers with `sendError` (02 A s21) |
| App and server split | `server` listens; `app` exports a Promise that resolves after MongoDB connects, imported as `appPromise`, so tests and server wait for the DB | `src/app.ts` exports the promise (`export =`) and `src/server.ts` imports it as `appPromise` (story 1.9). The old `initApp()` and `createApp()` are gone; no deck used those names |
| Mongoose | Schema, model, validation, query builder, hooks; `deleteOne`, `deleteMany`, `findOneAndUpdate`; async/await | Already used. `Model.remove()` (02A) no longer exists in Mongoose 7+, so tests use `deleteMany()`, as 02B does |
| TypeScript | `tsconfig.json` with `module: commonjs`, `target: es6`, `esModuleInterop`, `sourceMap`, `outDir: dist`, `strict`; plain `tsc`; ESLint; nodemon with ts-node; `@types` packages | The lecture options, one `tsconfig.json` (story 1.8; see Kept deviations) |
| Environment | `.env` for settings and secrets, read with `dotenv.config()` and `process.env.X` where used; secrets generated with `openssl rand -hex 64`; names `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `TOKEN_EXPIRATION`; `bcrypt.genSalt(10)` | Exactly that (story 1.8). No config module. The test env file is `.env.test`, loaded by the root `jest.setup.ts` (02B s15 beats the `.testenv` of 02A s56) |
| Testing | Jest with `ts-jest` and `supertest`; `*.test.ts`; `--runInBand`, `--coverage`, `--detectOpenHandles --forceExit` in the `test` script; `testTimeout`; clean the DB before and after tests; TDD | The `test` script and `jest.config.ts` as the decks show (story 1.8). Tests run against the local MongoDB in `MONGO_URI` (`movie-reviews-test`), not an in-memory one. Test file names, `test(`, shared state and the removal of the helpers come in Batch 4 |
| JWT | Header, payload and signature; signed with a server secret; the server verifies by recomputing the signature; access token sent in the Authorization header (`JWT <token>` in the lecture tests) | Token claims `{ _id }`; `authenticate` takes the second word of the header (`JWT <token>`), answers 401 `Unauthorized` with no token and 403 with the jwt error text for a bad one (story 1.11). Swagger documents the `JWT` scheme only (see Kept deviations, story 1.11) |
| Register | Validate input, check the user is not registered, hash the password with `bcrypt`, save, return the user | Register returns the user; `bcrypt` replaces `bcryptjs` (story 1.6); `genSalt(10)` (story 1.8). Status 200 with the saved user document, 400 on a duplicate (story 1.11) |
| Login | Validate input, find the user, compare the password, generate and return tokens | Login returns `{ accessToken, refreshToken }`; bad credentials are a 400 `bad email or password`, and a missing or malformed field is a 400 with the validator's text (story 1.11) |
| Refresh tokens | Short-lived access tokens; refresh token gets a new pair; refresh tokens are single use (rotation) and stored on the user as an array (multiple devices); reuse of an old refresh token invalidates all of the user's refresh tokens; logout invalidates the given refresh token | `POST /auth/refreshToken` and `POST /auth/logout`, with the refresh token as `Authorization: JWT <refreshToken>` and no body; refresh failures are 400, logout is 200 with an empty body or 403 (story 1.11). The steps are the slides' (`findById`, `includes`, `indexOf` and `splice`, `save`), kept single use by `optimisticConcurrency` (see Kept deviations, story 1.11) |
| Git | GitHub flow: branch, commits, pull request (merge main into the branch on conflict), merge, delete the branch | The merged local `a/*` branches were deleted (story 1.8). The 11 remote `a/*` branches of PRs #1 to #11 are still to be deleted by the owner, and "Automatically delete head branches" is still to be turned on in the repository settings: the build session was not allowed to do either. Every commit of those branches is in `main` by patch (`git cherry`) |

## Conflicts settled

The decks disagree in a few places. The checklist settles each one (K1 to K19). The ones that bear on tooling and env, and the API batch:

| Thing | Decision |
|---|---|
| Test env file (K1) | `.env.test` and a root `jest.setup.ts` in `setupFiles` (02B s15), not the `NODE_ENV` block with `.testenv` (02A s56) |
| Mongo URL variable (K4) | `MONGO_URI` (02B s18), not `DATABASE_URL` |
| Access-token expiry variable (K5) | `TOKEN_EXPIRATION` (02A s55, 02B s26); the secret is `ACCESS_TOKEN_SECRET` |
| `test` script (K12) | `tsc && jest --detectOpenHandles --coverage --forceExit --runInBand` |
| `jest` config file (K13) | `jest.config.ts` with the 02B s15 content |
| `start` script (K14) | `tsc && node dist/src/server.js` (01C s37) |
| Refresh path and handler (K7) | `POST /auth/refreshToken`, handler `refresh` (02 A s41, s60) |
| Failure statuses (K8) | Refresh failures are 400, logout failures 403 |
| Logout guard (K9) | No `authenticate` on logout: it takes the refresh token |
| Token claim (K10) | `{ _id }`, and `TokenInfo = { _id }` |
| Error body (K16) | `sendError`: `{ status: 'fail', message }` |
| Register status (K19) | 200 |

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
| `body-parser` | `bodyParser.json()` in the app file (02B s18) | used in `src/app.ts` (story 1.9) | A form-encoded body (`application/x-www-form-urlencoded`) is now parsed too, as `urlencoded({ extended: true })` does on the slide, so a form POST that used to be a 400 "missing body" can now reach the handler |
| `dotenv.config()` | `dotenv.config()` and `dotenv.config({ path: ".env.test" })` | the same calls with `quiet: true` | dotenv 17 and later print an "injected env" line on every call, which fills the test output |
| `author` in `package.json` | both partners' names | `amithevion` | The partner's name is not recorded in the repository; add it |
| `seed` script and `scripts` include | not a lecture point | removed | `scripts/seed.ts` does not exist; Half B adds the file, the script line and the include together |
| Parallel test files | not discussed | `--runInBand` only in the `test` script | `jest.config.ts` has only the six lecture keys, so `npx jest` alone would run files in parallel against the one database |

## Kept deviations (story 1.10)

| Item | Slide or checklist | Project | Why |
|---|---|---|---|
| Swagger registration | the decks show no API documentation | `registerDoc({ method, path, summary, tags, auth, request, responses })` beside each route line, in `src/common/register_doc.ts` | The brief requires a Swagger-documented REST API (KEEP (a), rows R2 and A12). It only registers the OpenAPI operation; it takes no router and no handler, and `defineRoute` is gone. `src/tests/unit/route-files.test.ts` fails when a route line has no operation (or the reverse), the bearer security and `authenticate` disagree, `auth: 'admin'` and `authorize('admin')` disagree, or a `validate(...)` schema is not the object given to `registerDoc`, because the two are now written twice; it does not compare summaries, tags, responses or examples |
| Route paths | relative to the mount, `/:id` (R3) | relative since story 1.11 (`/`, `/:id`, `/me`, `/login`), mounted at `/reviews`, `/users`, `/auth` | Changing them changed the HTTP API, so it came in the API batch (done) |
| `authenticate` position | `router.get(path, authenticate, handler)` | `authenticate`, then `validate(...)`, then `authorize(...)`, then the handler | Pair contract 3.1: a caller with a valid token and a malformed id gets 400 before 403. `validate` is the zod validation the brief asks for (KEEP (a)) |
| `routes/index.ts` | `router.get("/", ...)` mounted with `app.use('/', indexRouter)` | the slide code, mounted in `app.ts` since story 1.11: `GET /` answers 200 with `Movie Reviews API` | Rows F2, R10. It also has a `registerDoc` call, so the text is in Swagger (as `text/html`, what `res.send` of a string answers) |
| Router creation order | `import express; const router = express.Router();` then the other imports (checklist R1) | the same order | ES imports are hoisted, so it is only a matter of reading order |
| `movie_route.ts` and `user_route.ts` | one router per resource | `movie_route.ts` is an empty router; Half B adds its three admin user routes at the end of `user_route.ts` (`admin_routes.ts` is deleted) | Row F3. `user_route.ts` is Half A's file, so Half B adds those lines through a PR Half A approves, as for `app.ts` |
| `HttpMethod` | no `PATCH` (row R6) | `get`, `post`, `put`, `delete` only | Update is PUT |

## Kept deviations (story 1.9)

| Item | Slide or checklist | Project | Why |
|---|---|---|---|
| App promise failure | `.catch((err) => { console.log(err); })`, `reject` unused | logs, then `reject(err)` | With a never-settling promise a failed connect leaves the server waiting for ever and exits with code 0, and a test that awaits it times out. A rejection stops the server with an error and lets a test see the failure |
| `server.ts` | the slide code | the slide code; the old SIGINT/SIGTERM shutdown and `process.exit(1)` are gone | The checklist (A8) asks for the slide code. Ctrl+C ends the process; the connection is closed by the OS |
| Decoy password hash | row D4 and the Batch 2 note: delete the `hashSync` decoy | the `hashSync` call is gone; an unknown email still does one `bcrypt.compare` against a precomputed bcrypt hash constant (`UNKNOWN_EMAIL_HASH`: cost 10, hash of a random string, generated once and committed; it protects nothing and nothing is hashed or cached at run time) | An existing test (`user-service.test.ts`, "no timing shortcut") and the story 1.6 decision keep the login time about the same for an unknown email. Nothing hashes at load time or later and nothing blocks the event loop. Story 1.11 kept it (the login failure is one shared 400 either way) |
| `req.user` in handlers | `req.user` is set by `authenticate` | `req.user!` in the controllers | `express.d.ts` types `user` as optional because public routes have none; a handler of a protected route can rely on it |
| `req.user` shape | `{ _id, role }` (U6) | `{ _id, role }` since story 1.11 | Done with the token claims |
| Controller class exports | `export default` instance | the class is also a named export | Tests build their own instance (`new UserController()`), and `BaseController` is the base class of Half B's controllers (01C s44) |
| Connection at import | the promise connects when `app.ts` is imported | same | Any file that imports `app.ts` starts the connection; tests that need only the route files import them directly, and tests that use the app close the connection in `afterAll` |
| `validate` | none | writes `req.params`, `req.body` and `req.query` back | Checklist C10: handlers read `req.params.id`, `req.body.x`, `req.query.x`. `req.query` is set with `Object.defineProperty` because Express 5 makes it a getter |

## Kept deviations (story 1.11, the API batch)

The HTTP API follows the slides (checklist rows H1 to H21). These are the places where it still differs, and why.

| Item | Slide or checklist | Project | Why |
|---|---|---|---|
| Single-use refresh token under races | `findById`, `includes`, `indexOf` and `splice`, `save` (02 A s39, s41, s43, s60), which is not atomic | the same steps, plus `optimisticConcurrency: true` on the `User` schema and `retryOnVersionError` around each load-check-save | Two requests with one refresh token can both pass `includes` before either saves. With `optimisticConcurrency`, the second `save()` fails with a Mongoose `VersionError`; the handler loads the user again and repeats the steps, finds the token gone, and takes the reuse path (every token cleared, 400). Story 1.6's guarantees stay: single use, reuse clears all, logout invalidates, cap of 10. A user document inserted behind Mongoose's back has no `__v`, so no version check applies to it (only tests do this; the test factory writes `__v: 0`). Each `save()` raises `__v` by one, so `__v` in a login response is higher than the one register sent |
| Refresh replaces the token in place | `tokens[tokens.indexOf(token)] = refreshToken` (02 A s41) | the same, in place | Row U8, E01-REQ-130. The first version removed the old token and appended the new one; that was wrong against the slide |
| Cap of 10 tokens by `iat` (row U11, an addition) | no cap on the slides | past 10, `pruneRefreshTokens` drops the tokens with the oldest `iat` (read with `jwt.decode`; same-second ties go to the earlier array position), not the first array entries | With in-place replacement, array position is the login order, not the last use. A position-based cap would sign out a device that logged in first but refreshed recently, and its next refresh would hit the reuse path and clear every device (story 1.6 found this). E01-REQ-136 |
| Swagger token scheme | `Authorization: JWT <token>` (02 A s33, s54) | two `apiKey` header schemes, `JWT` (access token) and `RefreshJWT` (refresh token and logout); the user pastes `JWT <token>`. No `bearerAuth` | OpenAPI's `http` type with scheme `bearer` would make Swagger UI send `Bearer <token>`, which the slides never use. The server reads the second word of the header (`authHeaders.split(' ')[1]`, as the slide does), so `Bearer <token>` also works from curl, but nothing documents it |
| Token not kept across reloads in Swagger UI | none | Swagger UI keeps the token only for the open page | As in a real client app (story 1.7): the owner's rule is that what would not work like that in a real application does not work like that here |
| Content types in Swagger | none | 401 `Unauthorized` is `text/plain` (`res.sendStatus`), the jwt 403 text and `GET /` are `text/html` (`res.send` of a string), logout's 200 has an empty body | They are what Express answers, so Swagger says so (`src/tests/api/auth-middleware.test.ts` pins the types) |
| `?movie=` of a movie that does not exist | `GET /messages?sender=` filters (01 B s42) and returns an array, maybe empty | 404 `Movie not found.` | Kept from the old `GET /movies/{movieId}/reviews`: a caller who mistyped a movie id learns it. Every other filter (`?user=` too) returns `[]` when nothing matches |
| Rule methods in `ReviewController` | handlers do everything (01 C) | the handlers (`post`, `getAll`, `update`, `del`) call rule methods (`createReview`, `updateReview`, `removeReview`) that answer `{ value }` or `{ error, status }` | The rating-delta rules are tested without HTTP (story 1.5's tests). The handlers send the document or `sendError`. The old `AppError` classes are gone |
| `assertOwnerOrAdmin` | not in the slides | `isOwnerOrAdmin(actor, ownerId)`, a boolean; the handler answers the 403 with `sendError` | No thrown HTTP errors any more (row E1) |
| Errors a handler does not catch | none (the slides catch everything in each handler) | the last-resort `errorHandler` answers the same `{ status: 'fail', message }` (400 for a bad JSON body or a plain `Error`, 500 for the unexpected) | Express still needs one for body-parser failures and for anything a handler forgot; `errorMessage` keeps stacks, connection strings and stored values out of the text |
| Index route | `res.send("...")` | `Movie Reviews API` with `registerDoc` beside it | The same documentation rule as every other route |

The earlier decisions (the 10-token cap, `jwtid` in refresh tokens, the role read from the database, the decoy hash, `algorithms: ['HS256']`) stand as listed under "Kept on purpose".

## Kept on purpose, because the brief or a tool requires it

- Services hold shared logic such as rating totals, under the controllers (the brief asks for separation of responsibilities).
- Validation with zod, helmet, morgan, Swagger at `/api-docs`, `/health` and `GET /users/me` stay: no slide shows where they go, and the brief asks for them or they replace nothing.
- Unit, integration and API test folders stay (the brief requires the three levels); their files are renamed in Batch 4.
- A DB lookup of the user's role in `authenticate`, `jwtid` in refresh tokens, `algorithms: ['HS256']` in token verification, the 10-token cap and the user's `password` and `refresh_tokens` never leaving the API: the permission system needs them, and the brief requires correct operation.

The earlier line in this file that kept 201 for register, and the `mongodb-memory-server` choice, were not backed by the brief or a tool and are dropped: register answers 200 (K19, story 1.11), and tests use a real local MongoDB (story 1.8).

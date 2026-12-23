---
title: "Movie Reviews REST API — 50/50 Pair Split and Interface Contract"
template: arch-spine-companion
status: final
version: 5.8
created: 2026-12-17
updated: 2026-12-23
sources:
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
---

# 50/50 Pair Split and Interface Contract

This document splits the Movie Reviews API into two halves that two people build in parallel without editing the same files. It is a companion to the [architecture spine](../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md) (AD-15). Both partners agree to it before any code is written. A change to anything in section 3 needs both partners' OK. The course lectures win over this document where they disagree (`_bmad-output/initiative-movie-reviews-api/lectures.md`).

Version 5.8 (2026-12-23): at Amit and Lihi's request, nine fixes from a second review. Client mistakes that answered 500 are now a 4xx: a broken address or a null character in a movie search is a 400, an unsupported encoding or charset a 415, a form with over 1,000 fields a 413. `checkEnv` refuses the example secrets and one secret for both kinds of token. The genres of a movie must not repeat. `refresh_tokens` holds SHA-256 hashes, newest last; tokens stored before this version stop working, so everyone logs in once more. `POST /auth/logout` answers 204. A 201 has a `Location` header. CI checks Prettier, and `npm test` fails under 90% coverage. `.claude/` is no longer in the repository.

Version 5.7 (2026-12-23): at Lihi's request, `POST /auth/refresh-token` and `POST /auth/logout` take the refresh token from the JSON body, `{ refreshToken }`, and ignore the `Authorization` header. The slides (02 A s41, s43, s60) read it from the header. A body without `refreshToken`, or with an empty or non-text one, is a 400 `Refresh token is required.` from `validate`, like every other invalid input; a token that is sent but malformed, forged, expired or not stored is still a 401. Rotation and reuse detection do not change. The Swagger scheme `refreshBearerAuth` and the `registerDoc` mode `'refresh'` are gone, so the Authorize dialog has only `bearerAuth`; both routes are documented as `'public'`. This overrides the header wording of the versions below.

Version 5.6 (2026-12-23): at Amit's request, the HTTP API follows the general REST conventions where the slides differ. This overrides the statuses, `PUT` updates, plain arrays, plain-text token errors and `/auth/refreshToken` path of the versions below. `POST /auth/register` answers 201; a duplicate (email, movie, review) is a 409; bad credentials and every token failure, on refresh and logout too, are a JSON 401 with `WWW-Authenticate`; 403 means only "not allowed". The path is `POST /auth/refresh-token`. `PATCH` replaces `PUT` on `/movies/{id}` and `/reviews/{id}` (`PUT` there is a 404); `PUT /users/{id}/role` stays. `GET /movies`, `GET /reviews` and `GET /users` answer `{ data, meta }` with `page` and `limit`. Only the author edits a review; an admin can still delete it. A body over 100 KB is a 413, the 11th failed login of one IP address within 15 minutes is a 429, and a database that is down is a 503. The app promise checks the env values first (`checkEnv`), and one `registerPorts()` replaces the two port functions.

Version 5.5 (2026-12-23): at Amit's request, the Swagger schemes `JWT` and `RefreshJWT` are renamed `bearerAuth` and `refreshBearerAuth`, and the server accepts only `Authorization: Bearer <token>` (any letter case). The slides' `JWT <token>` is now a 401 like any other prefix, which overrides versions 5.2 and 5.3.

Version 5.4 (2026-12-23): at Amit's request, a member can delete their own account with `DELETE /users/me` (204; their reviews go and the ratings follow, the movies they added stay). An admin cannot delete their own account (`DELETE /users/me` or `DELETE /users/{id}`) or remove their own admin role (`PUT /users/{id}/role`): 403 `{ status: 'fail', message }`. The new route is Half A's; the two admin handlers are Half B's.

Version 5.3 (2026-12-23): at Amit's request, only the prefixes `Bearer` and `JWT` (any letter case) are accepted. Another prefix (`Basic <token>`), a token with no prefix, or a prefix with no token is a plain-text 401 `Unauthorized`, on the protected routes and on `POST /auth/refreshToken` and `POST /auth/logout`. With no header at all those two routes still answer 400 and 403, as in the slides.

Version 5.2 (2026-12-23): at Amit's request, the documented header is the standard `Authorization: Bearer <token>` (RFC 6750) instead of the slides' `JWT <token>`, for access and refresh tokens. The Swagger schemes `JWT` and `RefreshJWT` keep their names and become `http` with scheme `bearer`, so Swagger UI adds the prefix and the user pastes only the token. The token is still a JWT. No server change: `getTokenFromRequest` reads the second word of the header, so `JWT <token>` still works. The tests, including Half B's `src/tests/movie.test.ts`, send `Bearer`. This overrides the `JWT <token>` wording of the versions below.

Version 5.1 (2026-12-19): story 1.12, the test restructure (Batch 4 of `lectures-checklist.md`; the thread calls it batch 5). No HTTP change. The tests take the lecture layout and style. API tests are flat files named after the resource: Half A owns `src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts`, `docs.test.ts`, `app.test.ts` and `health.test.ts`, and **Half B writes `src/tests/movie.test.ts`** (its tests of the admin user routes go in the same file, or at the end of `src/tests/user.test.ts` through a PR Half A approves, like its route lines in `user_route.ts`) to the skeleton in section 3.6. Unit and integration tests are named in snake_case after the module under test (`unit/token_service.test.ts`, `integration/review_service.test.ts`). **`src/tests/helpers/` is gone**: `setupTestDb`, `api`, `createUser`, `loginAs`, `jwtHeader`, `insertMovie` and the other helpers no longer exist, so Half B writes each file's `beforeAll` and `afterAll` inline, registers a member through `POST /auth/register`, logs in through `POST /auth/login`, sends `Authorization: JWT <token>`, uses `test(` and `res.statusCode`, and chains its tests. `src/tests/api/` is gone.

Version 5.0 (2026-12-19): story 1.11, the API batch. **The HTTP API changes on purpose** so that it matches the lecture slides (`lectures-checklist.md`, section 3, rows H1 to H21 and HB1 to HB6). Half A builds it; Half B's part is a spec for the code it has not written yet. In short:

- No `/api/v1` prefix. `src/app.ts` mounts `indexRouter` at `/`, `authRoute` at `/auth`, `reviewRoute` at `/reviews`, `userRoute` at `/users` and `movieRoute` at `/movies`, then `healthRoute` and `docsRoute` at the root. The route files hold relative paths (`/login`, `/`, `/:id`, `/me`). `GET /` answers 200 with the text `Movie Reviews API`; `GET /health` is at the root only. The OpenAPI server URL is `/`.
- Auth routes (section 3.7): `POST /auth/register` 200 with the saved user document and a 400 for a duplicate; `POST /auth/login` 200 `{ accessToken, refreshToken }` and 400 `bad email or password` for bad credentials (a missing or malformed field is a 400 with the validator's text); `POST /auth/refreshToken` and `POST /auth/logout` take the refresh token as `Authorization: JWT <refreshToken>` with no body, refresh answers 400 on every failure and logout 200 (empty body) or 403. `authenticate` answers 401 `Unauthorized` (plain text) with no token and 403 with the jwt error text for a bad or expired token. Token claims are `{ _id }` (refresh also `jti`). `req.user` is `{ _id, role }`.
- Reviews: `GET /reviews` (`?movie=<id>`, `?user=<id>`), `POST /reviews` with `{ movie, rating, text }` (201), `GET`, `PUT` and `DELETE /reviews/:id`. `GET /movies/{movieId}/reviews`, `POST /movies/{movieId}/reviews` and `GET /users/me/reviews` are gone. A second review of one movie is a 400.
- Every response sends the stored document (`_id`, `__v`, ids as strings, no DTO mapping) and every list is a plain array with no paging. `UserDto`, `PublicUser`, `RatingSummary`, `MovieDto`, `ReviewDto`, `Page`, `ErrorBody`, `ErrorCode`, `AuthResult`, `TokenPair`, `PageSchema`, `parsePaging`, `toPage`, `AppError` and its subclasses are removed from the contract (section 3.2, 3.4).
- Errors are `{ status: 'fail', message }` from `sendError(res, message, status = 400)`; there are no codes and no `details`, and no 409. A handler catches its own errors and answers 400 with the text; the last-resort error handler uses the same shape (500 for anything unexpected).
- Swagger documents the `JWT` (access token) and `RefreshJWT` (refresh token) schemes as `apiKey` headers named `Authorization`; the user pastes `JWT <token>`. `Bearer <token>` is no longer documented (the server reads the second word of the header, so it still works from curl).
- Half B (HB1 to HB6, spec only): `GET /movies`, `POST /movies`, `GET`, `PUT` and `DELETE /movies/:id` on `movie_route.ts` mounted at `/movies`; `GET /movies` is a plain array filtered by query parameters; a movie is the stored document `{ _id, title, releaseYear, genres, director, actors, description, createdBy, ratingCount, ratingSum, averageRating, createdAt, updatedAt, __v }` (the brief's "number of reviews" is `ratingCount`); a duplicate movie is a 400 `{ status: 'fail', message }`; `GET /users`, `PUT /users/:id/role` and `DELETE /users/:id` go into `user_route.ts` (the list is a plain array of user documents); errors use `sendError`, and 401 and 403 come from Half A's `authenticate`. `UserAdmin` changes to match (section 3.4).
- Behind the HTTP change: `User` has `optimisticConcurrency: true` and the refresh and logout handlers follow the lecture steps (`findById`, `includes`, `indexOf` and `splice`, `save()`), run again on a `VersionError`, so a refresh token still works once when two requests race (section 3.7). `isOwnerOrAdmin(actor, ownerId)` (a boolean) replaces `assertOwnerOrAdmin`. The test helper `createUser` returns a user with `_id`; `bearer` is `jwtHeader`.

Version 4.4 (2026-12-17): story 1.10 (route files and Swagger registration; Batch 3 of `lectures-checklist.md`). No HTTP change. Route files are named `<resource>_route.ts` (`auth_route.ts`, `user_route.ts`, `review_route.ts`, `health_route.ts`, `docs_route.ts`; Half B's `movie_route.ts`, was `movies_routes.ts`) and each is `const router = express.Router()` ending in `export = router`; `src/app.ts` imports them as `authRoute`, `userRoute`, `reviewRoute`, `movieRoute`, `healthRoute` and `docsRoute`. `admin_routes.ts` is gone: Half B adds its three admin user lines at the end of `user_route.ts` (one router per resource), through a PR Half A approves, as for `app.ts`; their handlers go into `user_controller.ts`. `defineRoute` is gone. A route is one direct line, `router.<verb>(path, [authenticate,] [validate({ params, query, body }),] [authorize('admin'),] controller.method.bind(controller))`, and `registerDoc({ method, path, summary, tags, auth, request, responses })` beside it registers only the OpenAPI operation (OpenAPI-style `{id}` path, `auth` only says whether the operation carries bearer security). `src/common/index.ts` exports `validate` (`registerDoc` came with story 1.10 itself, not with the contract PR). A new unit test (`route-files.test.ts`) fails when a route line has no operation, an operation has no route line, bearer security and `authenticate` disagree, `auth: 'admin'` and `authorize('admin')` disagree, or a `validate(...)` schema is not the object registered with `registerDoc` (the list in section 1, under "Who does Swagger?", says exactly what it checks). `src/routes/index.ts` (`GET /`) exists but is not mounted until the API batch (version 5.0).

Version 4.3 (2026-12-17): story 1.9 (models, controllers, middleware folder, app and server; Batch 2 of `lectures-checklist.md`). No HTTP change. File names: `src/controllers/review_controller.ts` and `user_controller.ts` (were plural), and Half B's `src/controllers/movie_controller.ts` (the admin handlers go into `user_controller.ts`, so `admin_controller.ts` is not created). The middleware moved from `src/middleware/` to `src/common/` (`auth_middleware.ts` default-exports `authenticate`; `authorize` and `assertOwnerOrAdmin` stay named) and `src/db/` is gone. Models default-export `Review`, `User` and `Movie` with the interfaces `IReview`, `IUser` and `IMovie`; the schema objects are no longer exported (read `Movie.schema`); `User.password` and `User.refresh_tokens` replace `passwordHash` and `refreshTokens`. `BaseController<T>` takes only the model (`notFoundMessage` is a field), `create` is `post`, handlers read `req.params`, `req.query` and `req.body`, and `req.validated` is gone (`validate` writes the parsed values back; the exported type `RouteRequest` now takes only the auth mode, `RouteRequest<A>`). `src/app.ts` exports the promise (`export =`, imported as `appPromise`); `initApp()`, `createApp()` and `API_PREFIX` are gone, and the app promise calls `registerHalfAPorts()` once MongoDB is connected. `src/server.ts` is the slide code.

Version 4.2 (2026-12-17): story 1.8 (lecture tooling, config and env; Batch 1 of `lectures-checklist.md`). No HTTP change. The `config` module and `src/config/` are gone: `src/app.ts` calls `dotenv.config()` and each file reads `process.env.<NAME>` where it needs a value. The env names are `MONGO_URI` (was `MONGODB_URI`), `ACCESS_TOKEN_SECRET` (was `TOKEN_SECRET`), `REFRESH_TOKEN_SECRET`, `PORT`, `TOKEN_EXPIRATION` and `REFRESH_TOKEN_EXPIRATION`; `BCRYPT_ROUNDS` and `NODE_ENV` are gone (passwords use `bcrypt.genSalt(10)`). Tests read `.env.test` through the root `jest.setup.ts` and run against a local MongoDB (database `movie-reviews-test`); `mongodb-memory-server`, the global setup and `npm run test:coverage` are gone (`npm test` reports coverage). `npm run build`, `tsconfig.build.json` and the `seed` script line are gone; `npm start` runs `node dist/src/server.js`. Half B's seed PR adds `scripts/seed.ts`, the `seed` script and the `scripts` include in `tsconfig.json` back.

Version 4.1 (2026-12-17): story 1.6 adds refresh tokens (lecture 02 A). Login returns `{ user, accessToken, refreshToken, expiresIn }` (`AuthResult`); `POST /auth/register` returns the `UserDto` with no tokens; `POST /auth/refresh` rotates a refresh token into a new `TokenPair` and `POST /auth/logout` invalidates one (section 3.7); `authenticate` accepts `Authorization: JWT <token>` and `Bearer <token>`; the env names are `TOKEN_SECRET`, `TOKEN_EXPIRATION`, `REFRESH_TOKEN_SECRET` and `REFRESH_TOKEN_EXPIRATION` (they replace `JWT_SECRET` and `JWT_EXPIRES_IN`); passwords use the `bcrypt` package. The split is now 14 routes (Half A) and 8 routes (Half B). `User.refreshTokens` is a hidden Half A field. Jest runs one worker and forces `NODE_ENV=test`, and Mongoose validation and cast errors answer 400 `VALIDATION_ERROR` (section 3.1).

Version 4.0.1 (2026-12-17): Update routes use PUT as the lectures teach (story 3.3). `PUT /reviews/{id}` is Half A's; Half B builds `PUT /movies/{id}` and `PUT /users/{id}/role`. Bodies keep the partial shape (any subset of fields, an empty body is 400) and the rest of each route is unchanged. A `PATCH` to any of these gives the 404 error body.

Version 4.0 (2026-12-17): the code follows the lecture layout (story 1.5). `src/modules/` is gone; the source is `src/app.ts`, `src/server.ts`, `src/routes/`, `src/controllers/`, `src/models/`, `src/middleware/`, `src/services/`, `src/schemas/`, `src/common/`, `src/contracts/` and `src/docs/`, and the tests are `src/tests/**/*.test.ts` on Jest, ts-jest and supertest instead of Vitest. Ownership is now per file: Half B owns `src/routes/movies_routes.ts`, `src/routes/admin_routes.ts`, `src/controllers/movies_controller.ts`, `src/controllers/admin_controller.ts`, the request schemas and ports file named in section 1, their tests, `scripts/`, `.github/` and `docs/catalog-admin.md`; Half A owns everything else. Controllers extend the generic `BaseController` (`src/controllers/base_controller.ts`) and are bound when passed to routes. `initApp()` in `src/app.ts` connects MongoDB and resolves with the Express app; the server and the tests use it, and `createApp()` stays as the builder it calls. The single Movie model moves from `src/contracts/movie-schema.ts` to `src/models/movie_model.ts` with the same semantics (section 3.6). The repository layer is gone: controllers and models hold data access, and `src/services/` keeps only shared logic. `registerHalfAPorts()` is in `src/services/register_ports.ts` and `registerHalfBPorts()` in `src/services/register_half_b_ports.ts`. Environment values come from `.env`, or `.testenv` when `NODE_ENV` is `test`. Behavior of every route is unchanged.

Version 3.4 (2026-12-17): at Amit's request, Swagger UI moves from Half B to Half A: `GET /api-docs`, `GET /api-docs.json`, `src/docs/`, the DESIGN.md theme, the docs-parity test and the examples test. The split is now 12 routes (Half A) and 8 routes (Half B). Half B keeps movies, admin users, seed and CI, and still documents its own routes through `defineRoute`.

Version 3.3.1 (2026-12-17): section 3.5 names the file for `registerHalfBPorts()` (`src/modules/movies/register-ports.ts`, owned by Half B) and says Half A adds the single call in `createApp()` in the integration PR both partners approve (section 6); section 3.4 no longer says `app.ts` never changes again, only that it changes through PRs both partners approve. Section 3.5 also says `MovieRatings.setRatingTotals` on a missing movie is a no-op (not an error).

Version 3.3 (2026-12-17): section 3.5 says `createApp()` (and so the `api()` test helper) replaces any `ReviewCascade` set before it, so a test that injects one sets it after `api()` and restores `defaultReviewCascade`; Half B registers `MovieRatings` through a `registerHalfBPorts()` function called by `createApp()` and by the seed script, mirroring `registerHalfAPorts()`, not from an `index.ts` import.

Version 3.2 (2026-12-17): section 3.5 now says how ports are registered and read. Half A registers `ReviewCascade` through `registerHalfAPorts()` (`src/modules/register-ports.ts`), called first in `createApp()`, not as a side effect of importing a module. Half B must call `getReviewCascade()` and `getMovieRatings()` at call time and never keep the result in a module-level constant. Entry points that never build the app, such as the seed script, call `registerHalfAPorts()` themselves.

Version 3.1 (2026-12-17): review fixes after the contract PR. Section 3.1 check order is enforced by `defineRoute` (token, input, role). Section 3.4 states the real `AppError` constructor, that `/health` answers at two paths with one OpenAPI path, and that `PageSchema` is a factory. Section 3.6 says the Movie schema is not extended after import.

Version 3 (2026-12-17): Half A (Amit) takes the reviews and ratings routes; Half B takes admin users, Swagger serving, seed and CI. Mount paths, path form, paging rule and the single Movie model are pinned.

## 1. The split at a glance

| | **Half A — Amit: accounts, reviews, ratings and docs** | **Half B — Partner: catalog and administration** |
|---|---|---|
| In one line | The shared skeleton, sign-up and login, everything about reviews and the rating math, and Swagger UI | Everything about movies, the admin tools, seed data and CI |
| Routes to implement | `GET /`, `GET /health`, `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh-token`, `POST /auth/logout`, `GET /users/me`, `DELETE /users/me`, `GET /reviews`, `POST /reviews`, `GET /reviews/{id}`, `PATCH /reviews/{id}`, `DELETE /reviews/{id}`, `GET /api-docs`, `GET /api-docs.json` (**15**) | `GET /movies`, `POST /movies`, `GET /movies/{id}`, `PATCH /movies/{id}`, `DELETE /movies/{id}`, `GET /users`, `PUT /users/{id}/role`, `DELETE /users/{id}` (**8**) |
| Collections | `users` (model and auth), `reviews` | `movies` |
| Files owned | Everything not listed for Half B: `src/app.ts`, `src/server.ts`, `src/common/` (including the middleware), `src/contracts/`, `src/models/` (including `movie_model.ts`), `src/services/` (including `register_ports.ts`), `src/schemas/` (`auth_schemas.ts`, `review_schemas.ts`), `src/controllers/` (`base_controller.ts`, `auth_controller.ts`, `user_controller.ts`, `review_controller.ts`, `health_controller.ts`), `src/routes/` (`auth_route.ts`, `user_route.ts`, `review_route.ts`, `health_route.ts`, `docs_route.ts`, `index.ts`), `src/docs/`, `README.md`, `jest.config.ts` and the other root config files | `src/routes/movie_route.ts`, the three admin route lines at the end of `src/routes/user_route.ts` (added through a PR Half A approves), `src/controllers/movie_controller.ts`, and the files these need that Half B adds: `src/schemas/movie_schemas.ts`, `src/schemas/admin_schemas.ts`, `src/services/movie_service.ts`; `scripts/`, `.github/`, `docs/catalog-admin.md` |
| Tests owned | `src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts`, `docs.test.ts`, `app.test.ts`, `health.test.ts`, and every file under `src/tests/unit/` and `src/tests/integration/` that tests a Half A module | `src/tests/movie.test.ts`, and the unit and integration files for Half B's modules (`movie_controller`, `movie_schemas`, `admin_schemas`, `seed`) |
| Hard parts | Skeleton and contract PR, JWT, error handling, one-review rule, atomic rating updates, OpenAPI serving and the docs-parity test | Search, filters, sort and paging; admin cascades; CI with coverage gate |

Why this cut: each file has one owner, so no file is edited by both. The halves meet only through the contract files and two ports (section 3). Half A implements 15 routes and Half B 8 (version 5.4 added `DELETE /users/me`; version 3.4 moved the two docs routes to Half A at Amit's request; version 4.1 added refresh and logout; version 5.0 swapped `GET /users/me/reviews` for `GET /` and kept the count).

**Who does Swagger?** Both, in two layers:

- **Every route's documentation** is written by whoever owns the route. `registerDoc` (added by story 1.10, not by the contract PR) registers the OpenAPI operation, with schemas and examples, beside the route line. `src/tests/unit/route_files.test.ts` fails when (a) a route line has no operation or an operation has no route line, (b) the operation carries `bearerAuth` security but the line has no `authenticate`, or the reverse (the refresh and logout routes have neither, because they take the refresh token in the body), (c) the doc says `auth: 'admin'` but the line has no `authorize('admin')`, or the reverse, or (d) a schema object passed to `validate(...)` is not the same object given to `registerDoc` for that route. It does not compare summaries, descriptions, tags, responses or examples; the docs-parity and examples tests cover paths, methods and example presence.
- **Swagger UI itself** is Half A: serving `/api-docs` and `/api-docs.json`, the theme from DESIGN.md, the docs-parity test that fails when any route of either half is undocumented, and the test that every operation has an example.

## 2. How the work flows in git

```mermaid
flowchart LR
  C[Contract PR<br/>Half A writes, Half B approves] --> A1[A: Register and log in<br/>E01.1]
  A1 --> A2[A: Token, profile, guards<br/>E01.2]
  C --> B1[B: Movies CRUD<br/>E02.1]
  A4 --> A5[A: Swagger UI + parity test<br/>E01.4]
  A2 --> A3[A: Reviews and ratings<br/>E03.1, MovieRatings stub]
  A3 --> A4[A: My reviews, ReviewCascade<br/>E03.2]
  B1 --> B2[B: Search, filter, sort<br/>E02.2]
  B1 --> B3[B: Admin users<br/>E04.1, ReviewCascade stub]
  B3 --> B4[B: Seed + CI<br/>E04.2]
  A4 --> R[A: README and demo script]
  B2 --> I[Integration checkpoint<br/>stubs replaced, full suite]
  B4 --> I
  A5 --> I
  R --> I
```

1. **Contract PR first.** Half A opens one PR with the project skeleton and every file in section 3. Half B reviews and approves it. After it merges, neither partner edits those files without the other's OK.
2. **Parallel branches.** Branches `a/<story>` and `b/<story>`; each partner touches only their own folders. PRs need green tests.
3. **Stubs until the other side lands** (section 5).
4. **Integration checkpoint.** When both halves are merged, run the full suite and the README demo script together.

## 3. Contract

### 3.1 API conventions

No version prefix: the routes are at `/`, `/auth`, `/reviews`, `/users` and `/movies`, with the relative paths of the lectures. Since version 5.6 the status codes, `PATCH` and paging follow the general REST conventions; where they differ from the slides, `lectures.md` lists it:

- Errors: `{ "status": "fail", "message": "..." }`, always JSON, written by `sendError(res, message, status = 400)` (`src/common/send_error.ts`). No codes, no `details`. 400 for invalid input; 401 for no token, a bad or expired token, or bad credentials, always with `WWW-Authenticate: Bearer` (plus `error="invalid_token"` for a token that was sent and refused); 403 for a caller who is not allowed; 404 for a missing resource or an unknown route; 409 for a duplicate (email, review, movie); 413 for a body over 100 KB or a form with over 1,000 fields; 415 for an encoding or charset that is not supported; 429 for too many failed logins; 503 when the database is down; 500 for anything unexpected.
- Lists: `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`, where `data` holds the stored documents, newest first for movies and reviews and oldest first for users. `page` starts at 1; `limit` is 20 by default and 100 at most; anything else is a 400. Filters are query parameters (`GET /reviews?movie=<id>&user=<id>&page=2`). The helpers are in `src/common/paging.ts`: `pagingFields`, `pagingOf`, `skipOf`, `toPage`.
- Documents: sent as stored. Ids are 24-hex strings in `_id` (and in `movie`, `user`, `createdBy`), `__v` stays, dates are ISO 8601 UTC. `password` and `refresh_tokens` never leave (`select: false` and the schema's `toJSON`). Status: 200 read and update, 201 create (users, reviews and movies) with a `Location` header (`/users/me` for a new account), 204 delete. Updates are `PATCH` with any subset of the fields; the role is replaced whole, so it is a `PUT`.
- Check order: route → token → input → resource exists → permission → conflict. A route line lists `authenticate`, then `validate(...)`, then `authorize('admin')`, then the handler, in that order, so a caller with a valid token and a malformed id gets 400 before 403. A malformed id answers 400 with the message "id must be a valid id."
- Caught errors: `sendCaughtError(res, error)` picks the status and the text: a Mongoose `ValidationError` or `CastError` is a 400, a duplicate key a 409, a jwt error a 401, a lost database a 503, and anything else a 500 with a general text.
- Authorization header: `Authorization: Bearer <token>` (section 3.7). Swagger has one security scheme, `bearerAuth`, `http` with scheme `bearer`, so the user pastes only the token. The refresh token goes in the body, not in this header.

### 3.2 Shared types — `src/contracts/dto.ts`

```ts
export type Role = 'user' | 'admin';

export const GENRES = [
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family',
  'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western',
] as const;
export type Genre = (typeof GENRES)[number];
```

The contract no longer has DTOs: the API sends the stored documents (the interfaces `IUser`, `IReview` and `IMovie` in the models describe them). What stays is `Role`, `GENRES` and `Genre`.

Zod schemas that describe the documents for OpenAPI (`ErrorResponse` = `{ status: 'fail', message }`, `User`, `Movie`, `Review`) are in `src/contracts/schemas.ts`; Half B documents its routes with `Movie`.

### 3.3 Data model ownership (ERD)

| Model | Collection | Owner | What the other half may use |
|---|---|---|---|
| `User` | `users` | Half A | Half B: `populate('createdBy', 'name')`; the `UserAdmin` functions in 3.4 for admin routes. Never `password` or `refresh_tokens` (both are `select: false`). |
| `Review` | `reviews` | Half A | Nothing directly; Half B uses the `ReviewCascade` port. |
| `Movie` | `movies` | Half B | Nothing directly; Half A uses the `MovieRatings` port. |

Fields, limits and indexes are as in the architecture spine ERD. `Movie.ratingCount`, `ratingSum` and `averageRating` are stored on the movie and changed only through `MovieRatings`, which only Half A's reviews service calls.

### 3.4 Platform API that Half A provides — `src/common/`, `src/controllers/base_controller.ts` and `src/services/`

| Export | Signature | Behavior |
|---|---|---|
| `authenticate` (`src/common/auth_middleware.ts`, default export) | Express middleware | Reads the token from the `Authorization` header (`Bearer <token>`), verifies it, loads the User and sets `req.user: AuthUser`. No token, another prefix or no prefix: 401 `Unauthorized`. A bad or expired token or a refresh token: 401 with the jwt error text. A token whose user is gone: 401 `user not found`. All are `{ status: 'fail', message }` |
| `authorize(...roles: Role[])` (`src/common/auth_middleware.ts`) | middleware factory | 403 `{ status: 'fail', message }` when `req.user.role` is not listed |
| `AuthUser` | `{ _id: string; role: Role }` | Type of `req.user`; role read from the database on each request |
| `isOwnerOrAdmin(actor, ownerId)` (`src/common/auth_middleware.ts`) | function returning `boolean` | True when the actor owns the resource or is an admin; the handler answers 403 with `sendError` otherwise. Editing a review checks the author only |
| `registerDoc({ method, path, summary, tags, auth, request, responses })` (`src/common/register_doc.ts`) | function | Registers the OpenAPI operation into `openApiRegistry`; it takes no router and no handler (the route line is written in the route file); `method`: `'get' \| 'post' \| 'put' \| 'patch' \| 'delete'`; `auth`: `'public' \| 'user' \| 'admin'`; `'user'` and `'admin'` add `bearerAuth` security and the 401 of `authenticate` (`'admin'` also the 403 of `authorize`); a response may carry `text` (and `textType`) for a plain-text body; every response with a JSON body needs an example |
| `validate({ params?, query?, body? })` (`src/common/validate.ts`) | middleware factory | Parses the three parts with zod, replaces them on the request, answers 400 `{ status: 'fail', message }` otherwise; goes between `authenticate` and `authorize` on a route line |
| `openApiRegistry` (`src/common/openapi_registry.ts`) | zod-to-openapi registry | Half A builds the document from it in `src/docs/`; it includes every operation registered when the document is requested |
| `req.body`, `req.params`, `req.query` | parsed by zod | `validate` replaces them with the parsed values (a query is replaced with `Object.defineProperty`, because Express 5 makes it a getter), so a handler reads them directly. There is no `req.validated` |
| `sendError(res, message, status = 400)` (`src/common/send_error.ts`) | function | Answers `{ status: 'fail', message }`. Every handler catches its own errors and calls it, as in lecture 02 A s21; use it for a 404 or 403 too (`sendError(res, 'Movie not found.', 404)`) |
| `sendCaughtError(res, error)` (`src/common/send_error.ts`) | function | The answer of a `catch`: `errorMessage(error)` as the text and `errorStatus(error)` as the status (section 3.1). The jwt errors keep their message, Mongoose validation, cast and duplicate-key errors become plain text, and any other error is "Something went wrong. Try again." |
| Env values | `process.env.<NAME>` (no module) | `src/app.ts` calls `dotenv.config()` first; every file reads `process.env` where it uses a value. Names: `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `PORT`, `TOKEN_EXPIRATION`, `REFRESH_TOKEN_EXPIRATION`; `ADMIN_EMAIL`, `ADMIN_PASSWORD` (used by seed). Read a token expiry at the moment you sign. `checkEnv()` (`src/common/check_env.ts`) rejects the app promise with the names of the missing ones, except `PORT`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. It also rejects the example secrets and two equal secrets |
| `BaseController<T>` (`src/controllers/base_controller.ts`) | generic class, `constructor(model: Model<T>)`; the 404 text is the overridable field `notFoundMessage`; the file also default-exports `createController(Model)` | Holds the Mongoose model and gives it the handlers `getAll`, `getById`, `post`, `update` and `del`, plus the overridable `listFilter(req)` and `listSort()` (the handlers send the stored documents; there is no `toDto`) and `findDoc(id)`. Each handler catches its own errors and answers with `sendError`; `post` answers 201, `del` answers 204. Half B's movie controller and the admin handlers (in `user_controller.ts`) extend it and override what differs; handlers are `(req: Request, res: Response)` and handlers use `this`, so bind them when passing them to a route (`controller.getById.bind(controller)`) |
| the app promise (`src/app.ts`, `export =`) | `Promise<Express>`, imported as `appPromise` | Checks the env values, connects MongoDB, registers the ports, builds the app and resolves with it; `server.ts` and the tests await it. There is no `initApp()` or `createApp()` |
| `UserAdmin` / `userAdmin` (`src/services/user_service.ts`) | `list({ page, limit }): Promise<{ users: StoredUser[]; total: number }>` (oldest first), `setRole(id, role): Promise<StoredUser \| null>`, `remove(id): Promise<boolean>`, `exists(id): Promise<boolean>`, `createUser({ name, email, password, role }): Promise<{ user: StoredUser } \| { error: string; status: 400 \| 409 }>` | Data access for Half B's admin routes and seed. `StoredUser` is the user document without `password` and `refresh_tokens`. `setRole` returns `null` and `remove` returns `false` for an unknown or malformed id (the route answers 404 with `sendError`); `createUser` hashes the password with the `bcrypt` package and answers `{ error, status }` for a registered email (409) or a password over 72 bytes (400); `remove` deletes only the user document |

Mounting is fixed in `src/app.ts` by the contract PR: `indexRouter` (`src/routes/index.ts`) at `/`, `authRoute` at `/auth`, `reviewRoute` at `/reviews`, `userRoute` at `/users` and `movieRoute` (`src/routes/movie_route.ts`, Half B) at `/movies`; `healthRoute` and `docsRoute` (`src/routes/docs_route.ts`, Half A since version 3.4) are mounted at the root, `healthRoute` once (`GET /health` only, no versioned twin). The route files hold the relative paths of the lectures (`/login`, `/`, `/:id`), and the OpenAPI server URL is `/`, so a documented path is the full path (`/auth/login`). Each route file creates `const router = express.Router()` and ends with `export = router`. Half B's `movie_route.ts` starts as an empty router. After the contract PR, `src/app.ts` changes only through a PR both partners approve (section 6), as for the `registerPorts()` call (section 3.5). `registerDoc` takes the full OpenAPI-style path (`/movies/{id}`) and the route line beside it takes the relative Express path (`/:id`). `authenticate`, `authorize` and `isOwnerOrAdmin` work from the contract PR onward; `UserAdmin` arrives with Half A's second story (E01.2).

### 3.5 Ports between the halves — `src/contracts/ports.ts`

```ts
// Half B implements (movies module), Half A calls (reviews service).
export interface MovieRatings {
  /** Resolves true when the movie exists. */
  exists(movieId: string): Promise<boolean>;
  /** Atomically adds countDelta to ratingCount and sumDelta to ratingSum, and recomputes averageRating. */
  applyRatingDelta(movieId: string, countDelta: number, sumDelta: number): Promise<void>;
  /** Overwrites the stored totals (used by recalculation). */
  setRatingTotals(movieId: string, count: number, sum: number): Promise<void>;
}

// Half A implements (reviews service), Half B calls (movie delete and admin user delete).
export interface ReviewCascade {
  /** Deletes every review of the movie. Returns how many. */
  removeAllByMovie(movieId: string): Promise<number>;
  /** Deletes every review by the user and updates each affected movie's summary. Returns how many. */
  removeAllByUser(userId: string): Promise<number>;
}
```

Wiring: `src/contracts/registry.ts` exports `setMovieRatings`/`getMovieRatings` and `setReviewCascade`/`getReviewCascade`. Until a real implementation is registered, the getters return the stubs in section 5.

- **`registerPorts()`** in `src/services/register_ports.ts` registers both real ports, `MovieRatings` and `ReviewCascade` (one function since version 5.6). It is idempotent and does not depend on import order. The app promise calls it once MongoDB is connected, before it builds the app. Any entry point that does not build the app, such as the seed script or a service test that wants the real ports, calls it once before using them. The app promise (`appPromise`, which the API tests await in `beforeAll`) replaces any port set before it resolved; a test that injects one sets it after `await appPromise` in `beforeAll` and restores the default afterwards.
- **`setRatingTotals` on a missing movie is a no-op.** It must not throw, because Half A's cascades may rebuild a movie's totals after the movie is already gone. Half B's implementation keeps this behavior, and so does the default `MovieRatings` in `src/contracts/registry.ts` (pinned by `src/tests/integration/movie_ratings_stub.test.ts`).
- **Read ports at call time.** Code that uses a port calls `getReviewCascade()` or `getMovieRatings()` inside the function that needs it, every time. It never stores the result in a module-level constant, a default argument or a constructor field that is built at import time: a value captured at load keeps the stub forever, whatever is registered later. Half A's reviews controller and review service follow this rule: they call `getMovieRatings()` on every use.

### 3.6 Test tooling and test skeleton — `jest.config.ts` and `src/tests/`

Tests run on Jest with ts-jest and supertest (`npm test` is `tsc && jest --detectOpenHandles --coverage --forceExit --runInBand`; coverage is written to `coverage/lcov-report/index.html`; `test_auth`, `test_review` and `test_user` run one flat file each). `jest.config.ts` holds only `preset`, `testEnvironment`, `roots`, `setupFiles`, `testMatch`, `testTimeout`, `slowTestThreshold` and `coverageThreshold` (90%; both added 2026-12-23). Test files end in `.test.ts` and live under `src/tests/`. The root `jest.setup.ts` loads `.env.test` (committed, test values only, with secrets made by `openssl rand -hex 64`); its `MONGO_URI` is `mongodb://localhost:27017/movie-reviews-test`, so a MongoDB must run on the machine, and Half B's CI must start one. Every test file shares that database, so the files run one after another (`--runInBand`).

There are **no shared test helpers** (since version 5.1): each file is self-contained, as in the lectures (02 A s46 to s54, 02 B s20 to s27). Half B's `src/tests/movie.test.ts` follows the same skeleton as Half A's API files:

```ts
import request from "supertest";
import appPromise from "../app";
import mongoose from "mongoose";
import { Express } from "express";
import Movie from "../models/movie_model";
import User from "../models/user_model";

const userEmail = "test@test.com";
const userPassword = "Secret123"; // must pass the password rules
let app: Express;
let accessToken = "";
let id = "";

beforeAll(async () => {
  app = await appPromise;
  await Movie.deleteMany();
  await User.deleteMany();
  await request(app).post("/auth/register").send({ name: "Test", email: userEmail, password: userPassword });
});

async function loginUser() {
  const response = await request(app).post("/auth/login").send({ email: userEmail, password: userPassword });
  accessToken = response.body.accessToken;
}
beforeEach(async () => { await loginUser(); });

afterAll((done) => { mongoose.connection.close(); done(); });

describe("Movie test", () => {
  test("movie create", async () => {
    const res = await request(app).post("/movies").set("Authorization", "Bearer " + accessToken).send({ /* ... */ });
    expect(res.statusCode).toEqual(201);
    id = res.body._id;
  });
});
```

A test that needs a member with a role or a second member registers one in its own `describe`, with a new email; an admin is a registered member whose `role` the test sets with `User.updateOne`. The tests of one `describe` run in order and share state such as `id`; there is no `beforeEach` that cleans the database in an API file.

`src/models/movie_model.ts` holds the Mongoose schema for `Movie` (fields and indexes from the ERD) and registers the model once: `const Movie = mongoose.model<IMovie>('Movie', movieSchema); export default Movie;`. Half B imports `Movie` from `src/models/movie_model.ts` (its `MovieController` extends `BaseController<IMovie>` with it) and never registers a second model. The schema object is not exported; use `Movie.schema` when a test needs it.

**Rule: the Movie schema is not extended after import.** `movie_model.ts` compiles the model when it is imported, and Mongoose reads the schema at that moment, so methods, statics or virtuals added to `Movie.schema` later never reach the model. Half B puts movie behaviour (queries, mapping to `MovieDto`) in its controller and, where shared, in `src/services/movie_service.ts`. Any change to the schema itself (fields, indexes, virtuals, statics) is made in `src/models/movie_model.ts` in a PR both partners approve. `src/tests/integration/movie_schema.test.ts` documents this.

### 3.7 Tokens and the token routes (Half A, stories 1.6 and 1.11)

The method is lecture 02 A. Half B reads none of this at run time; it needs `authenticate` and `authorize` only, and it must never select or return `User.refresh_tokens`.

| Route | Request | Success | Failure |
|---|---|---|---|
| `POST /auth/register` | `{ name, email, password }` | 201 the saved user document (`_id`, `name`, `email`, `role`, `createdAt`, `updatedAt`, `__v`), no tokens | 400 (invalid input); 409 `user already registered` |
| `POST /auth/login` | `{ email, password }` | 200 `{ accessToken, refreshToken }` | 401 `bad email or password` (unknown email, wrong password, a password over 72 bytes); after 10 of these from one IP address within 15 minutes, 429 `Too many failed logins. Try again later.` with `Retry-After`; a missing or malformed field is a 400 `{ status: 'fail', message }` from the validator with its own text (for example `Password is required.`, `Email must be a valid email address.`) |
| `POST /auth/refresh-token` | `{ refreshToken }` | 200 `{ accessToken, refreshToken }` | 400 `Refresh token is required.` (missing, empty or not a text); 401 with the jwt error text (malformed, forged or expired) or `invalid request` (not stored, or the user is gone) |
| `POST /auth/logout` | `{ refreshToken }` | 204 | 400 `Refresh token is required.` (missing, empty or not a text); 401 with the jwt error text (malformed, forged or expired) or `invalid request` (not stored, or the user is gone) |

- **Access token:** HS256, payload `{ _id }` (plus `iat` and `exp`), signed with `ACCESS_TOKEN_SECRET`, valid for `TOKEN_EXPIRATION` (15 minutes in `.env.example`). Sent as `Authorization: Bearer <token>`; the role is still read from the database on each request. `TokenInfo` is `{ _id }`.
- **Refresh token:** HS256, payload `{ _id, jti }` with a unique `jti`, signed with `REFRESH_TOKEN_SECRET` (a different secret, so neither kind passes as the other), valid for `REFRESH_TOKEN_EXPIRATION` (7 days in `.env.example`). Each login stores the SHA-256 hash of its refresh token (`hashToken`) in the user's `refresh_tokens` array, one entry per device, so a leaked database holds no usable token. The newest is last, and the array is capped at 10 entries (`MAX_REFRESH_TOKENS`, `addRefreshToken` in `src/services/user_service.ts`): past 10, the least recently used device is dropped, which also clears out the expired ones. The dropped device's next refresh finds its token missing, takes the reuse path below and signs out all of the user's devices.
- **Rotation (02 A s41, s60):** refresh verifies the token, loads the user with `findById`, checks that `refresh_tokens` includes the token's hash, signs the next pair, takes the old hash out, adds the new one last, and `save()`s. The posted token never works again.
- **Single use under races:** two requests with the same token could both pass `includes` before either saves. The `User` schema has `optimisticConcurrency: true`, so the second `save()` fails with a `VersionError`; `retryOnVersionError` (`src/services/user_service.ts`) then runs the whole load, check and save again on the fresh document, where the token is gone, so the second request takes the reuse path. Only one request succeeds, and after such a race the user's stored tokens end empty. A user document with no `__v` (inserted behind Mongoose's back) is not protected, because there is no version to compare; every user created through Mongoose has `__v`, and every `save()` raises it by one (so the `__v` in a login response is higher than the one register sent).
- **Reuse:** IF a validly signed refresh token is not stored (used before, logged out, or never issued), THEN refresh clears every refresh token of that user and answers 401 `invalid request`.
- **Logout:** removes the sent token with `indexOf` and `splice`, answers 204 and leaves the user's other devices signed in; a validly signed token that is not stored is reuse, exactly as in refresh: every refresh token of that user is cleared and the answer is 401 `invalid request`; a missing token answers 400, an invalid or expired one 401, and neither clears anything. The access token stays valid until it expires. Logout has no `authenticate` (as in the slides, it needs the refresh token, not an access token).
- **Passwords:** hashed with the `bcrypt` package, `bcrypt.genSalt(10)` then `bcrypt.hash(password, salt)` (INV-7). A password over 72 bytes is refused (bcrypt would cut it), at login with the same 401 as a wrong password.

## 4. Who builds what

| Story | Half | Needs from the other half |
|---|---|---|
| Contract PR: skeleton, contracts, test tooling (part of E01.1) | A | Review and approval |
| E01.1 Visitors register and log in (+ `/health`) | A | — |
| E01.6 Members stay signed in with refresh tokens and can log out (`/auth/refresh-token`, `/auth/logout`) | A | — |
| E01.11 The HTTP API follows the lectures: no `/api/v1`, header tokens, stored documents, plain arrays, `{ status, message }` errors (version 5.0) | A | Half B follows the new conventions in its routes (HB1 to HB6) |
| E01.2 Members use their token (`/users/me`, `authenticate`, `authorize`, `UserAdmin`) | A | — |
| E03.1 Members review a movie and see its rating update | A | `MovieRatings` (stub until E02.1) |
| E03.2 My reviews, `ReviewCascade` implementation, rating recalculation | A | — |
| README: requirement map, design decisions, demo script | A | B's section in `docs/catalog-admin.md` |
| E02.1 Members add, edit and delete movies (+ `MovieRatings` implementation) | B | `ReviewCascade` for movie delete (stub until E03.2) |
| E02.2 Anyone searches, filters, sorts and pages the catalog | B | — |
| E04.1 Admins list, promote and remove users | B | `UserAdmin` (E01.2), `ReviewCascade` (stub until E03.2) |
| E01.5 The code follows the lectures: layout, `BaseController`, the app promise, Jest | A | Half B follows the same layout and test tooling in its files |
| E01.4 Swagger UI, `/api-docs.json`, theme, docs-parity and example tests | A | Half B's routes appear once B documents them with `registerDoc` |
| E04.2 Seed script and CI with coverage gate | B | `UserAdmin.createUser` (E01.2) |

## 5. Stubs until the other side lands

| Half | Stub | Behavior | Replaced when |
|---|---|---|---|
| A | `MovieRatings` default | Works on the `movies` collection through the contract movie schema, with the same atomic update | B registers the real one (E02.1) |
| B | `ReviewCascade` default | Both methods return `0` and delete nothing | A registers the real one (E03.2) |
| B | Admin tests before E01.2 | Register a member through `POST /auth/register`, set its role with `User.updateOne`, and log in (no `createUser()` helper since 5.1) | No change needed |

## 6. Rules both partners follow

- Touch only your own files; a change in a file of the other half is a request, not a commit.
- Change a contract file (`src/contracts/*`, `src/models/movie_model.ts`, signatures in 3.4, `src/app.ts`, `jest.config.ts`, `package.json` dependencies) only in a PR both approve.
- Follow the lecture methods (`lectures.md`): extend `BaseController`, bind handlers when passing them to routes, get the app from `appPromise`, and write tests as `*.test.ts` for Jest.
- All dependencies are added in the contract PR; a later dependency goes in its own small PR.
- Conventional commits; tests before or with their implementation (TDD).
- Each half keeps line coverage of its own files at 80% or more.

---
type: epic
title: "Foundation and accounts"
parent: initiative-movie-reviews-api
covers: [CAP-1, CAP-7]
okrs: [OKR-1, OKR-2, OKR-3, OKR-4, OKR-5]
invariants: [INV-2, INV-6, INV-7, INV-8, INV-9, INV-10, INV-11, INV-12]
sources:
  - _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
companions:
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
refined: true
risk: high
---

# Foundation and accounts

## Description

Half A (Amit) of the pair split. Sets up the service skeleton and the shared contract files both partners build on (config, health, error shape, validation, `defineRoute`, test harness, ports), and delivers register, login, own profile, the authentication middleware, the role guard and `UserAdmin`. Ends with the README that maps every assignment requirement. Source: PRD E01 and the [pair contract](../../pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md).

## Outcome

A new user registers, logs in and calls `GET /users/me` with the token; all three test layers run green with `npm test`; the partner builds on the merged contract PR without editing Half A files.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Requirements mapped in README to endpoint and passing test | 0% | 100% to endpoint | 100% to endpoint and test | Plus Swagger example each | README table review at each epic close | E01–E04 (gate in E04) |
| OKR-2 | Commands from fresh clone to passing tests, no external services | n/a | ≤ 3 commands | `npm ci && npm test` | Plus CI green on every PR | CI on main; fresh-clone check at E04 close | E01, E04 |
| OKR-3 | Routes documented in Swagger with examples | 0% | 100% listed | 100% with schemas and examples | Plus failing test when undocumented | Docs-parity API test, every test run | E01 (S4) |
| OKR-4 | Line coverage of `src/` | 0% | 70% | 80% | 90% | `npm run test:coverage` in CI | E01 (tooling), E04 (gate) |
| OKR-5 | Protected endpoints with 401, 403 and 400 API tests | 0% | 100% for 401 | 100% for 401, 403, 400 | Plus 404 and 409 everywhere | API test inventory at each epic close | E01–E04 |

## Invariants

- **INV-2 — Authenticated writes:** IF a create, update or delete request has no valid access token, THEN the API shall reject the request with status 401.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-7 — Password secrecy:** The API shall store passwords only as salted hashes.
- **INV-8 — No hash exposure:** The API shall exclude password hashes from every response.
- **INV-9 — Validate first:** IF a request body, query or path parameter fails validation, THEN the API shall reject the request with status 400 before any database write.
- **INV-10 — Self-registered role:** The API shall assign the role `user` to every self-registered account.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.
- **INV-12 — Hermetic tests:** The test suite shall run without network access to external services.

## Requirements

- **E01-REQ-01 — Register:** WHEN a visitor submits a valid name, email and password, the API shall create a User and return 201 with an AuthResult.
- **E01-REQ-02 — Duplicate email:** IF the email is already registered, THEN the API shall reject the registration with status 409.
- **E01-REQ-03 — Password rules:** IF the password is shorter than 8, longer than 72, or lacks a letter or a digit, THEN the API shall return 400.
- **E01-REQ-04 — Login:** WHEN a user submits a matching email and password, the API shall return 200 with an AuthResult holding a signed access token.
- **E01-REQ-05 — Bad credentials:** IF the email is unknown or the password does not match, THEN the API shall return 401 with one shared message.
- **E01-REQ-06 — Own profile:** WHEN an authenticated user requests `GET /users/me`, the API shall return 200 with that user's UserDto.
- **E01-REQ-07 — Invalid token:** IF a protected request has a missing, malformed, expired or wrongly signed token, THEN the API shall return 401.
- **E01-REQ-08 — Deleted user token:** IF the token's user no longer exists, THEN the API shall return 401.
- **E01-REQ-09 — Role guard:** IF a user without the admin role calls an admin-only route, THEN the API shall return 403.
- **E01-REQ-10 — Health:** WHEN a client requests `GET /health`, the API shall return 200 with the service status and the database state.
- **E01-REQ-11 — Docs served:** The API shall serve Swagger UI at `/api-docs` and the OpenAPI JSON at `/api-docs.json`.
- **E01-REQ-12 (OKR-3) — Docs parity test:** IF a registered route has no matching OpenAPI operation, THEN the docs-parity test shall fail.
- **E01-REQ-13 — Unknown route:** IF a request matches no route, THEN the API shall return 404 in the ErrorResponse shape.
- **E01-REQ-14 — Unexpected error:** IF an unhandled error occurs, THEN the API shall return 500 with code `INTERNAL_ERROR` and no stack trace.
- **E01-REQ-15 — Config check:** IF a required environment variable is missing or invalid at startup, THEN the server shall exit with a message naming the variable. (Superseded by E01-REQ-59.)
- **E01-REQ-16 (OKR-2) — One-command tests:** The test suite shall run unit, integration and API tests through `npm test` without an external database. (Superseded by E01-REQ-55.)
- **E01-REQ-17 (OKR-4) — Coverage report:** WHEN `npm run test:coverage` runs, the test runner shall report line coverage for `src/`. (Superseded by E01-REQ-47.)
- **E01-REQ-18 — Quality scripts:** The project shall provide `npm run lint` and `npm run typecheck` scripts that pass on the main branch.
- **E01-REQ-19 (OKR-5) — Edge-path tests:** Each protected route in this epic shall have API tests for 401, and for 403 and 400 where they apply.
- **E01-REQ-20 — Shared contract:** The contract PR shall contain every file and signature that sections 3.2 to 3.6 of the pair contract name.
- **E01-REQ-21 — Partner routers:** The app shall mount the partner's movies, admin and docs routers, which start as empty exported routers.
- **E01-REQ-22 (OKR-1) — Requirement map:** The README shall map every assignment requirement A-01 to A-16 to its endpoint or artifact and at least one test.
- **E01-REQ-23 — Design decisions:** The README shall list the decision taken on each open gap of the assignment brief.
- **E01-REQ-24 — Run and demo steps:** The README shall give install, seed, run and test steps and a demo script for the required video.
- **E01-REQ-25 — Lecture layout:** The source tree shall use the lecture layout: `src/app.ts`, `src/server.ts`, `src/routes/`, `src/controllers/`, `src/models/` and `src/middleware/`. (Superseded by E01-REQ-78 and E01-REQ-80.)
- **E01-REQ-26 — Base controller:** The controllers shall share a generic `BaseController` class that holds a Mongoose model.
- **E01-REQ-27 — App promise:** The app module shall export an `initApp()` function that connects MongoDB and then resolves with the Express app. (Superseded by E01-REQ-83 and E01-REQ-86.)
- **E01-REQ-28 — Jest runner:** The test suite shall run with Jest, `ts-jest` and `supertest`.
- **E01-REQ-29 — Jest settings:** The Jest configuration shall match only `.test.ts` files, run in band and report coverage to `coverage/lcov-report`. (Superseded by E01-REQ-53 and E01-REQ-47.)
- **E01-REQ-30 — Test env file:** WHEN `NODE_ENV` is `test`, the config module shall load `.testenv` instead of `.env`. (Superseded by E01-REQ-54.)
- **E01-REQ-31 — Lecture scripts:** The package scripts shall include `test`, `start`, `lint` and `devstart` as the lectures define them. (Superseded by E01-REQ-47.)
- **E01-REQ-32 — Dev server:** WHEN a developer runs `npm run devstart`, nodemon shall run `src/server.ts` through ts-node.
- **E01-REQ-33 — Token pair:** WHEN a user logs in, the API shall return an access token and a refresh token.
- **E01-REQ-34 — Stored refresh tokens:** The users model shall store each valid refresh token of a user in an array.
- **E01-REQ-35 — Refresh:** WHEN a client posts a valid refresh token to `POST /auth/refresh`, the API shall rotate it into a new token pair.
- **E01-REQ-36 — Reuse detection:** IF a posted refresh token is not stored for its user, THEN the API shall clear all refresh tokens of that user.
- **E01-REQ-37 — Logout:** WHEN a client posts a valid refresh token to `POST /auth/logout`, the API shall invalidate that refresh token.
- **E01-REQ-38 — Token schemes:** The authenticate middleware shall accept only the `Bearer` scheme in the Authorization header, and answer 401 to any other.
- **E01-REQ-39 — Register result:** WHEN a visitor registers, the API shall return 201 with the new user and no tokens.
- **E01-REQ-40 — bcrypt:** The users code shall hash passwords with the `bcrypt` package.
- **E01-REQ-41 — Memory only:** The Swagger UI page shall hold an entered token only in the memory of the open page.
- **E01-REQ-42 — Persist off:** The Swagger UI page shall set `persistAuthorization` to false.
- **E01-REQ-43 — Reload asks again:** WHEN a user reloads the Swagger UI page, the page shall show no token until the user clicks Authorize again.
- **E01-REQ-44 — Reload hint:** The OpenAPI description shall tell the user to click Authorize again after a reload.
- **E01-REQ-45 — Docs agree:** The README, DESIGN.md, EXPERIENCE.md and the UX summary shall describe a token that is held only for the open page.
- **E01-REQ-46 — Package fields:** The `package.json` shall declare `main` as `dist/src/server.js`, plus an `author` and the `ISC` license.
- **E01-REQ-47 — Lecture scripts:** The package scripts shall include `devstart`, `start`, `lint`, `format`, `typecheck`, `test`, `test_auth`, `test_review` and `test_user`, with the commands in the lectures checklist.
- **E01-REQ-48 — No extra scripts:** The package scripts shall omit `build`, `test:coverage` and `seed`.
- **E01-REQ-49 — One tsconfig:** WHEN `tsc` runs, the compiler shall read the single `tsconfig.json` and emit CommonJS to `dist/src/server.js`.
- **E01-REQ-50 — Lecture compiler options:** The `tsconfig.json` shall hold the lecture options, plus an extra option only where `lectures.md` records the reason.
- **E01-REQ-51 — ESLint globals:** The ESLint config shall set Node globals from the `globals` package.
- **E01-REQ-52 — ESLint rules:** The ESLint config shall not enable `consistent-type-imports`.
- **E01-REQ-53 — Jest config:** The `jest.config.ts` shall hold only `preset`, `testEnvironment`, `roots`, `setupFiles`, `testMatch`, `testTimeout` and `slowTestThreshold` (the last one added 2026-12-23).
- **E01-REQ-54 — Test env file:** WHEN Jest starts a test file, the root `jest.setup.ts` shall load `.env.test` with `dotenv`.
- **E01-REQ-55 — Real test database:** The test suite shall use the MongoDB at `MONGO_URI` from `.env.test`, database `movie-reviews-test`.
- **E01-REQ-56 — No memory server:** The project shall not depend on `mongodb-memory-server`.
- **E01-REQ-57 — Env names:** The `.env.example` and `.env.test` files shall name `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `PORT`, `TOKEN_EXPIRATION` and `REFRESH_TOKEN_EXPIRATION`.
- **E01-REQ-58 — Old names gone:** The env files shall not name `MONGODB_URI`, `TOKEN_SECRET`, `BCRYPT_ROUNDS` or `NODE_ENV`.
- **E01-REQ-59 — Env read in place:** The app shall call `dotenv.config()` at start and read `process.env.<NAME>` where it uses a value.
- **E01-REQ-60 — Expiry read at sign time:** WHEN the API signs a token, it shall read the token expiry from `process.env` at that call.
- **E01-REQ-61 — Salt rounds:** WHEN the API hashes a password, it shall call `bcrypt.genSalt(10)` and then `bcrypt.hash(password, salt)`.
- **E01-REQ-62 — Dependencies:** The `package.json` shall list `body-parser`, `@types/body-parser` and `globals`.
- **E01-REQ-63 — Docs agree with tooling:** The README, `lectures.md` and the env parts of the pair contract shall name the new variables, `.env.test` and the local MongoDB.
- **E01-REQ-64 — Merged branches deleted:** The repository shall delete the head branch of each merged pull request, including the `a/*` branches merged so far.
- **E01-REQ-65 — Model exports:** Each file in `src/models/` shall export its Mongoose model as the default export: `Review`, `User` or `Movie`.
- **E01-REQ-66 — Model interfaces:** Each model file shall name its interface `IReview`, `IUser` or `IMovie`, and export no schema object.
- **E01-REQ-67 — Model registration:** Each model shall register through `mongoose.model` with no re-registration guard.
- **E01-REQ-68 — User fields:** The `User` model shall store the bcrypt hash in `password` and the refresh tokens in `refresh_tokens`, both `select: false`.
- **E01-REQ-69 — Base controller constructor:** The `BaseController<T>` constructor shall take only the model; its 404 text is the overridable field `notFoundMessage`.
- **E01-REQ-70 — Base controller post:** WHEN a client creates a document, the `post` handler shall build it with `new this.model(req.body)` and `save()`.
- **E01-REQ-71 — Controller factory:** The `base_controller.ts` file shall default-export `createController`, which returns a `BaseController` for a model.
- **E01-REQ-72 — Resource controllers:** The review and user controllers shall extend `BaseController` and default-export `reviewController` and `userController`.
- **E01-REQ-73 — Controller files:** The controller files shall be named `review_controller.ts` and `user_controller.ts`.
- **E01-REQ-74 — Handler signature:** Every controller handler shall have the signature `(req: Request, res: Response)`.
- **E01-REQ-75 — Handler input:** Every controller handler shall read its input from `req.params`, `req.query` and `req.body`.
- **E01-REQ-76 — Auth controller:** The auth controller shall default-export `{ register, login, logout, refresh }`, which are plain `(req, res)` functions.
- **E01-REQ-77 — Auth handler logs:** The auth handlers shall not print debug output (changed 2026-12-23; they used to log their own name, as in the slides).
- **E01-REQ-78 — Middleware in common:** The `authenticate`, `authorize`, `assertOwnerOrAdmin`, `validate`, `errorHandler` and `notFound` middleware shall live in `src/common/`.
- **E01-REQ-79 — Authenticate default export:** The `auth_middleware.ts` file shall default-export `authenticate`.
- **E01-REQ-80 — Folders gone:** The project shall not contain `src/middleware/` or `src/db/`.
- **E01-REQ-81 — Validate writes back:** WHEN `validate` accepts a request, it shall replace `req.body`, `req.params` and `req.query` with the parsed values.
- **E01-REQ-82 — No validated property:** The request shall not carry a `validated` property.
- **E01-REQ-83 — App promise:** The `src/app.ts` module shall export, with `export =`, a promise that resolves with the Express app.
- **E01-REQ-84 — App connects:** WHEN the app promise starts, it shall connect MongoDB with `mongoose.connect(process.env.MONGO_URI)` and log the connection events.
- **E01-REQ-85 — App builds:** WHEN MongoDB is connected, the app promise shall build the Express app with `body-parser`, register Half A's ports and resolve with it.
- **E01-REQ-86 — Old app names gone:** The `src/app.ts` module shall not export `initApp`, `createApp` or `API_PREFIX`.
- **E01-REQ-87 — Server:** WHEN the app promise resolves, `src/server.ts` shall listen on `process.env.PORT || 3000`.
- **E01-REQ-88 — Health reads the connection:** WHEN a client requests `GET /health`, the health controller shall read `mongoose.connection.readyState` itself.
- **E01-REQ-89 — Service creates users:** The user service shall create users with `new User({...}).save()`.
- **E01-REQ-90 — No hash at load:** The services shall not hash a password at module load.
- **E01-REQ-91 — Same HTTP behavior:** WHEN a client calls any route, the API shall answer as before, except that it parses a urlencoded body (row A5).
- **E01-REQ-92 — Docs agree with structure:** The README, `lectures.md` and the pair contract shall name the new files, exports and the app promise.
- **E01-REQ-93 — Route file names:** Each file in `src/routes/` shall be named `<resource>_route.ts` (`auth_route.ts`, `review_route.ts`, `user_route.ts`, `movie_route.ts`, `health_route.ts`, `docs_route.ts`), plus `index.ts`.
- **E01-REQ-94 — Route file form:** Each route file shall create its router with `express.Router()` and export it with `export = router`.
- **E01-REQ-95 — No named router exports:** No route file shall export a named router.
- **E01-REQ-96 — Router names in the app:** The `src/app.ts` module shall import the routers as `authRoute`, `reviewRoute`, `userRoute`, `movieRoute`, `healthRoute` and `docsRoute`.
- **E01-REQ-97 — Direct route lines:** Each API route shall be one `router.<verb>(path, ...middleware, controller.method.bind(controller))` line in its route file.
- **E01-REQ-98 — Check order:** WHEN a request reaches a protected route, the route line shall check the token, the input and the role, in that order, before the handler.
- **E01-REQ-99 — Doc registration:** The `registerDoc` function in `src/common/register_doc.ts` shall register one OpenAPI operation in `openApiRegistry`.
- **E01-REQ-100 — Doc-only:** The `registerDoc` function shall take no Express router.
- **E01-REQ-101 — No patch method:** The `HttpMethod` type of `registerDoc` shall list `get`, `post`, `put` and `delete` only.
- **E01-REQ-102 — Registration beside each route:** Each API route line shall have a `registerDoc` call beside it.
- **E01-REQ-103 — Auth agrees with docs:** A documented operation shall carry bearer security exactly when its route line holds `authenticate`.
- **E01-REQ-104 — defineRoute gone:** The files under `src/`, outside the tests, shall contain neither `defineRoute` nor a `src/common/define_route.ts` file.
- **E01-REQ-105 — Admin router gone:** The project shall not contain `src/routes/admin_routes.ts`.
- **E01-REQ-106 — Movie router:** The `movie_route.ts` file shall export an empty router for Half B's movie routes.
- **E01-REQ-107 — Index router:** The `src/routes/index.ts` file shall answer `GET /` with `Movie Reviews API` through `res.send`.
- **E01-REQ-108 — Index not mounted:** The app shall not mount the index router before the API batch.
- **E01-REQ-109 — Same HTTP behavior:** WHEN a client calls any route, the API shall answer as before.
- **E01-REQ-110 — Same OpenAPI document:** The document at `GET /api-docs.json` shall list the same operations as before.
- **E01-REQ-111 — Docs agree with routes:** The README, `lectures.md`, the pair contract and the arch spine shall name the `_route.ts` files, `registerDoc` and the `export = router` form.
- **E01-REQ-112 — Mounts:** The app shall mount `indexRouter` at `/`, then `authRoute`, `reviewRoute`, `userRoute` and `movieRoute` at `/auth`, `/reviews`, `/users` and `/movies`.
- **E01-REQ-113 — No prefix:** The API shall serve `/health`, `/api-docs` and `/api-docs.json` at the root and no path under `/api/v1`.
- **E01-REQ-114 — Index route:** WHEN a client calls `GET /`, the API shall answer 200 with the text `Movie Reviews API`.
- **E01-REQ-115 — Relative paths:** Each route file shall declare its paths relative to its mount, such as `/register`, `/refreshToken`, `/`, `/:id` and `/me`.
- **E01-REQ-116 — Review routes:** The API shall answer `POST /reviews`, `GET /reviews`, `GET /reviews/:id`, `PUT /reviews/:id` and `DELETE /reviews/:id`.
- **E01-REQ-117 — Old review paths gone:** The API shall not answer `/movies/:movieId/reviews` or `/users/me/reviews`.
- **E01-REQ-118 — Review filters:** WHEN a client calls `GET /reviews?movie=<id>` or `?user=<id>`, the API shall answer 200 with a plain array, newest first.
- **E01-REQ-119 — Unknown movie filter:** IF the movie in `?movie=` does not exist, THEN the API shall answer 404.
- **E01-REQ-120 — Review create:** WHEN a member posts `{ movie, rating, text }` to `POST /reviews`, the API shall answer 201 with the saved review document.
- **E01-REQ-121 — Author from token:** The API shall take the `user` of a new review from the token, never from the body.
- **E01-REQ-122 — Documents as stored:** The API shall send stored documents as they are, with `_id`, `__v` and id references as strings.
- **E01-REQ-123 — No secrets:** The API shall never send the `password` or `refresh_tokens` of a user.
- **E01-REQ-124 — Plain lists:** WHEN a route answers a list, the API shall send a plain JSON array without paging parameters.
- **E01-REQ-125 — Register:** WHEN a visitor posts a valid `{ name, email, password }` to `POST /auth/register`, the API shall answer 200 with the saved user document.
- **E01-REQ-126 — Duplicate email:** IF the email is already registered, THEN `POST /auth/register` shall answer 400 `{ status: 'fail', message }`.
- **E01-REQ-127 — Login:** WHEN the email and password match, `POST /auth/login` shall answer 200 `{ accessToken, refreshToken }`.
- **E01-REQ-128 — Login failure:** IF the email or password does not match, THEN `POST /auth/login` shall answer 400 with the message `bad email or password`.
- **E01-REQ-129 — Refresh:** WHEN a client posts to `POST /auth/refreshToken` with `Authorization: Bearer <refreshToken>`, the API shall answer 200 `{ accessToken, refreshToken }`.
- **E01-REQ-130 — Refresh replaces in place:** WHEN a refresh succeeds, the API shall replace the stored token at its own position with the new one.
- **E01-REQ-131 — Refresh failure:** IF the refresh token is missing, invalid, expired or not stored, THEN `POST /auth/refreshToken` shall answer 400 `{ status: 'fail', message }`.
- **E01-REQ-132 — Logout:** WHEN a client posts to `POST /auth/logout` with `Authorization: Bearer <refreshToken>`, the API shall remove that token and answer 200 with an empty body.
- **E01-REQ-133 — Logout failure:** IF the logout token is missing, invalid, expired or not stored, THEN `POST /auth/logout` shall answer 403.
- **E01-REQ-134 — Reuse locks out:** IF a validly signed refresh token that is not stored reaches refresh or logout, THEN the API shall clear every refresh token of that user.
- **E01-REQ-135 — Single use under races:** WHEN two requests send the same refresh token at once, the API shall let at most one of them rotate it.
- **E01-REQ-136 — Token cap:** The API shall keep at most 10 refresh tokens per user, dropping expired ones first and then those with the oldest `iat`.
- **E01-REQ-137 — Token claims:** The access and refresh tokens shall carry `{ _id }` and no other user claim.
- **E01-REQ-138 — Token from header:** The `getTokenFromRequest` function shall return the token that follows `Bearer` in the `authorization` header, and nothing for any other header.
- **E01-REQ-139 — No token:** IF a protected route gets no token, THEN `authenticate` shall answer 401 with the text `Unauthorized`.
- **E01-REQ-140 — Bad token:** IF the token is invalid, expired or belongs to a deleted user, THEN `authenticate` shall answer 403 with the error text.
- **E01-REQ-141 — Request user:** WHEN the token is valid, `authenticate` shall set `req.user = { _id, role }` from the database.
- **E01-REQ-142 — sendError:** The `sendError(res, message, status = 400)` function in `src/common/send_error.ts` shall answer `{ status: 'fail', message }`.
- **E01-REQ-143 — Handlers catch:** Each handler shall catch its own errors and answer through `sendError`.
- **E01-REQ-144 — Last resort:** The `errorHandler` and `notFound` functions shall answer in the `sendError` shape with 400, 404 or 500.
- **E01-REQ-145 — No AppError:** The project shall hold no `AppError` class.
- **E01-REQ-146 — Statuses:** The API shall answer 400 for a duplicate, 403 for a non-owner, 404 for a missing resource and 204 for a delete.
- **E01-REQ-147 — Validate writes back:** WHEN `validate` accepts a request, it shall write the parsed values to `req.params`, `req.query` and `req.body`.
- **E01-REQ-148 — Validate rejects:** IF `validate` rejects a request, THEN it shall answer 400 through `sendError` before any write.
- **E01-REQ-149 — Optimistic concurrency:** The `User` schema shall use `optimisticConcurrency` so that a concurrent save fails with a version error.
- **E01-REQ-150 — Swagger server and paths:** The OpenAPI document shall use the server URL `/` and list exactly the routes above with their bodies, statuses and examples.
- **E01-REQ-151 — Swagger security:** The OpenAPI document shall define a `bearerAuth` security scheme for access tokens and a `refreshBearerAuth` scheme for refresh and logout, both `http` bearer.
- **E01-REQ-152 — Request file:** The repository shall hold a root `request.rest` with one `###` block per route.
- **E01-REQ-153 — Docs agree:** The README, `lectures.md` and the checklist shall describe this API.
- **E01-REQ-154 — Pair contract:** The pair contract shall be version 5.0 with Half B's spec rows HB1 to HB6.
- **E01-REQ-155 — Route-fact test:** WHEN the route-agreement helper reads a line holding `authorize('admin')`, it shall report the admin fact.
- **E01-REQ-156 — Flat API test files:** The tests of the running app shall live in flat files named `auth`, `review`, `user`, `docs`, `app` and `health` under `src/tests/`.
- **E01-REQ-157 — No old folders:** The folders `src/tests/api/` and `src/tests/helpers/` shall not exist.
- **E01-REQ-158 — Test file names:** The unit and integration test files shall take snake_case names after the module under test, such as `unit/token_service.test.ts`.
- **E01-REQ-159 — No test helpers:** No test shall import `setupTestDb`, `api`, `createUser`, `loginAs`, `bearer` or `insertMovie`.
- **E01-REQ-160 — Inline hooks:** Each test file that uses the database shall await `appPromise` in its own `beforeAll` and empty its collections with `deleteMany`.
- **E01-REQ-161 — Connection close:** Each test file that uses the database shall close the connection in `afterAll((done) => { mongoose.connection.close(); done(); })`.
- **E01-REQ-162 — Test style:** The tests shall use `test(` and not `it(`, call the app with `request(app)`, and check statuses with `res.statusCode`.
- **E01-REQ-163 — Chained API tests:** The API test files shall hold no `beforeEach` database clean, so the tests of one `describe` run in order and share state.
- **E01-REQ-164 — Sign-in in setup:** WHEN an API test file needs a member, it shall register the member in `beforeAll`, log in, and send `Authorization: Bearer <token>`.
- **E01-REQ-165 — Index test:** WHEN `GET /` is called, a test in `auth.test.ts` shall expect 200.
- **E01-REQ-166 — Token tests:** The auth tests shall cover a tampered token, a token that expired after 3 seconds, refresh and its reuse, and logout.
- **E01-REQ-167 — Missing password:** WHEN a login body has no password, a test shall expect 400 with the message `Password is required.`.
- **E01-REQ-168 — Test scripts:** The scripts `test_auth`, `test_review` and `test_user` shall each run the matching flat file.
- **E01-REQ-169 — Coverage kept:** Every behavior tested before the restructure shall still be tested after it.
- **E01-REQ-170 — Line coverage:** The line coverage of the production code shall not fall below the value it had before the restructure.
- **E01-REQ-171 — Docs agree:** The README, `lectures.md`, the checklist and the pair contract (version 5.1) shall name the new test files.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** Visitors register and log in on the shared skeleton | A visitor registers and logs in through the API, on a skeleton that already has config checks, health, the error shape, validation, `defineRoute`, working `authenticate`/`authorize`/`assertOwnerOrAdmin`, the test harness and every shared contract file from the pair contract. | E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-20, E01-REQ-21 | INV-2, INV-6, INV-7, INV-8, INV-9, INV-10, INV-11, INV-12 | OKR-2, OKR-4 |
| **S2** Members use their token on protected routes | A logged-in member reads their own profile with the token, every edge path of the token is tested on a real route, and `UserAdmin` gives the partner's admin routes and seed their user data access. | E01-REQ-06, E01-REQ-19 | INV-2, INV-6, INV-8, INV-11 | OKR-5 |
| **S3** A grader runs, tests and demos the API from one README | A grader follows the README to install, test, seed and run the API, finds each assignment requirement mapped to its endpoint and tests, and reads the design decisions and the video demo script. | E01-REQ-22, E01-REQ-23, E01-REQ-24 |  | OKR-1 |
| **S4** Graders explore and try the API in Swagger UI | A grader opens `/api-docs`, sees every route of both halves grouped by tag with examples, authorizes once with a token and runs calls from the page; a test fails when any route is undocumented. | E01-REQ-11, E01-REQ-12 | INV-11, INV-12 | OKR-3 |
| **S5** The code follows the course lectures' layout and test tooling | The source moves to the lecture layout (routes, controllers with a BaseController, models, middleware), the app starts through `initApp()`, tests run on Jest with ts-jest and supertest, and the lecture scripts and `.testenv` work. | E01-REQ-25, E01-REQ-26, E01-REQ-27, E01-REQ-28, E01-REQ-29, E01-REQ-30, E01-REQ-31, E01-REQ-32 | INV-11, INV-12 | OKR-2, OKR-4 |
| **S6** Members stay signed in with refresh tokens and can log out | Login returns an access token and a refresh token; refresh rotates the pair, reuse of an old refresh token locks out all of the user's refresh tokens, and logout invalidates one; register returns the user; passwords use bcrypt. | E01-REQ-33, E01-REQ-34, E01-REQ-35, E01-REQ-36, E01-REQ-37, E01-REQ-38, E01-REQ-39, E01-REQ-40 | INV-2, INV-6, INV-7, INV-8, INV-10 | OKR-5 |
| **S7** Swagger UI forgets the token when the page reloads | Swagger UI keeps the access token only in the memory of the open page, as a real client app would; after a reload the grader clicks Authorize again. | E01-REQ-41, E01-REQ-42, E01-REQ-43, E01-REQ-44, E01-REQ-45 | INV-11, INV-12 | OKR-3 |
| **S8** Tooling, config and env follow the lectures | The package scripts and fields, `tsconfig.json`, ESLint, the Jest config and the env file names and variables follow the lecture decks, the zod config module gives way to `dotenv` and `process.env`, and tests run on a local MongoDB; no HTTP change. | E01-REQ-46, E01-REQ-47, E01-REQ-48, E01-REQ-49, E01-REQ-50, E01-REQ-51, E01-REQ-52, E01-REQ-53, E01-REQ-54, E01-REQ-55, E01-REQ-56, E01-REQ-57, E01-REQ-58, E01-REQ-59, E01-REQ-60, E01-REQ-61, E01-REQ-62, E01-REQ-63, E01-REQ-64 | INV-12 | OKR-2, OKR-4 |
| **S9** Models, controllers, common middleware, app and server follow the lectures | The models, controllers, middleware, app module and server take the lecture names and code shapes: default-exported models, `createController`, plain auth handlers, middleware in `src/common/`, and an app module that exports the promise; no HTTP change. | E01-REQ-65, E01-REQ-66, E01-REQ-67, E01-REQ-68, E01-REQ-69, E01-REQ-70, E01-REQ-71, E01-REQ-72, E01-REQ-73, E01-REQ-74, E01-REQ-75, E01-REQ-76, E01-REQ-77, E01-REQ-78, E01-REQ-79, E01-REQ-80, E01-REQ-81, E01-REQ-82, E01-REQ-83, E01-REQ-84, E01-REQ-85, E01-REQ-86, E01-REQ-87, E01-REQ-88, E01-REQ-89, E01-REQ-90, E01-REQ-91, E01-REQ-92 | INV-8, INV-11, INV-12 | OKR-2, OKR-4 |
| **S10** Route files and Swagger registration follow the lectures | The route files take the lecture names and form (`<resource>_route.ts`, `export = router`, one direct `router.<verb>` line per route), `defineRoute` gives way to a doc-only `registerDoc`, the empty admin router goes and `src/routes/index.ts` is written but not mounted; no HTTP change. | E01-REQ-93, E01-REQ-94, E01-REQ-95, E01-REQ-96, E01-REQ-97, E01-REQ-98, E01-REQ-99, E01-REQ-100, E01-REQ-101, E01-REQ-102, E01-REQ-103, E01-REQ-104, E01-REQ-105, E01-REQ-106, E01-REQ-107, E01-REQ-108, E01-REQ-109, E01-REQ-110, E01-REQ-111 | INV-2, INV-9, INV-11, INV-12 | OKR-2, OKR-3, OKR-4 |
| **S11** The HTTP API follows the lectures | The API loses its `/api/v1` prefix and takes the lecture mounts and paths; `GET /` answers; refresh and logout read the refresh token from `Authorization: Bearer <token>`; authentication, refresh and logout follow the slides, with optimistic concurrency keeping the token rules; handlers answer through `sendError` as `{ status: 'fail', message }`; responses are the stored documents and lists plain arrays; reviews live under `/reviews`; Swagger, `request.rest`, README and the pair contract (5.0) describe it. | E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115, E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124, E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128, E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136, E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141, E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148, E01-REQ-149, E01-REQ-150, E01-REQ-151, E01-REQ-152, E01-REQ-153, E01-REQ-154, E01-REQ-155 | INV-2, INV-6, INV-8, INV-9, INV-11, INV-12 | OKR-2, OKR-3, OKR-5 |
| **S12** Tests follow the lecture layout and style | The tests move to the lecture layout and style: flat API files named after the resource, snake_case unit and integration files, `test(` and `res.statusCode`, hooks inside each file, chained tests with register and login in setup, and no shared helpers; no HTTP change. | E01-REQ-156, E01-REQ-157, E01-REQ-158, E01-REQ-159, E01-REQ-160, E01-REQ-161, E01-REQ-162, E01-REQ-163, E01-REQ-164, E01-REQ-165, E01-REQ-166, E01-REQ-167, E01-REQ-168, E01-REQ-169, E01-REQ-170, E01-REQ-171 | INV-12 | OKR-2, OKR-4 |

## Done when

- `npm ci && npm test` passes with unit, integration and API suites against a local MongoDB (OKR-2 Good, INV-12; since story 1.8 the tests no longer start an in-memory database).
- The contract PR is merged and the partner can mount routers and call ports without editing Half A files (E01-REQ-20, E01-REQ-21).
- Register, login and `GET /users/me` work through the API with the bearer token (E01-REQ-01, E01-REQ-04, E01-REQ-06).
- API tests cover 401, 403 and 400 for this epic's protected routes (OKR-5 Good).
- The README maps A-01 to A-16 to endpoints and tests (OKR-1 Good).
- Swagger UI at `/api-docs` shows every documented route, and the docs-parity test passes (OKR-3 Good, INV-11).

## Boundaries

- Non-goal: movies, admin user routes, seed script and CI — partner (Half B).
- Touch point: Swagger UI and `/api-docs.json` — built here from `openApiRegistry`; Half B documents its own routes through `registerDoc` (story 1.10; it was `defineRoute`), and the docs-parity test covers both halves.
- Touch point: MongoDB connection and test database helpers — owned here, reused by the partner.

## References

- parent — _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md, section Capabilities
- prd — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md, section Epic map (E01)
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md, sections Invariants and decisions, Data model (ERD)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md

## Notes

- Decision: 2026-12-17 — No `prd-epic` needed: the PRD, its saved notes for this epic, the architecture spine and EXPERIENCE.md settle behavior, edge cases and measures; requirements derived here.
- Decision: 2026-12-17 — No `arch-epic` or `ux-epic`: the architecture spine fixes contracts and the ERD, and the product has no screens beyond Swagger UI (Amit approved API only).
- Decision: 2026-12-17 — E01-REQ-11 (docs served) and E01-REQ-12 (docs parity test) moved back to Half A at Amit's request (pair contract 3.4); story S4.
- Decision: 2026-12-17 — README requirements moved here from E04 (former E04-REQ-09..11) as E01-REQ-22..24; Amit owns the submission README.
- Decision: 2026-12-17 — Story 3 (README) waits on E03 story 2 on purpose: it maps the finished half to its tests. The epic-level order conflict this creates is accepted; E01 closes after E03.
- Decision: 2026-12-17 — Story 2 waits on story 1 (it extends the users module and auth); story 1 ships as two PRs, contract first.
- Decision: 2026-12-17 — Amit asked to follow the course lectures strictly (`lectures.md`): Jest, lecture folder layout, refresh tokens with rotation, `bcrypt`, PUT for updates. Stories S5 and S6.
- Decision: 2026-12-17 — Amit asked that Swagger UI does not keep the token across reloads, because a real app would not store it that way. Story S7 reverses the `persistAuthorization` choice of S4.
- Decision: 2026-12-17 — Amit asked for the lecture decks to be followed strictly, names and structure included, and accepted HTTP API changes (`lectures-checklist.md`). Story S8 is its Batch 1: tooling, config and env, no API change. It supersedes E01-REQ-15, 16, 17 and 30 (and the Jest and script wording of 29 and 31); INV-12 is read as "no external service": the local MongoDB on 127.0.0.1 is not one.
- Decision: 2026-12-17 — Story S10 is Batch 3 of the lecture audit: route files, `registerDoc` instead of `defineRoute`, no HTTP change. It supersedes the `defineRoute` wording of the epic description and story 1.1 (S1), and the `*_routes.ts` names in the story 1.5 layering test.
- Decision: 2026-12-19 — Amit chose to match the slides fully, HTTP API included. Story S11 is the API batch: no `/api/v1` prefix, relative paths, header refresh token, `sendError` bodies, stored documents, plain arrays. It supersedes the response shapes, the `{ error: { code, message } }` body, 409 for duplicates (INV-4), 401 for a bad token (INV-2), `expiresIn`, the paged envelope and the `/api/v1` mounts of stories S1 to S10.
- Decision: 2026-12-23 — Amit chose the standard `Authorization: Bearer <token>` over the slides' `JWT <token>`, so that Swagger UI adds the prefix (pair contract 5.2). It changes the header in E01-REQ-129, 132, 151 and 164; the server still accepts `JWT`.
- Decision: 2026-12-23 — Amit asked that any prefix other than `Bearer` or `JWT`, or none, is a 401 (pair contract 5.3). It changes E01-REQ-38 and 138.
- Decision: 2026-12-23 — Amit asked that Swagger UI shows only the standard Bearer setup: the schemes are `bearerAuth` and `refreshBearerAuth` and that the server accepts only `Bearer`, not `JWT` (pair contract 5.5). It changes E01-REQ-38, 138 and 151.
- Decision: 2026-12-23 — Amit asked that the HTTP API follows the general REST conventions where the slides differ (pair contract 5.6): 201 for register, 409 for duplicates, a JSON 401 for wrong credentials and every token failure, `PATCH` updates, paged lists and `/auth/refresh-token`. It changes E01-REQ-115, 116, 118, 124, 126, 128, 129, 131, 133, 139 and 140.
- Decision: 2026-12-23 — Lihi asked that refresh and logout take the refresh token from the JSON body, `{ refreshToken }`, with a 400 for a missing or non-text field, and that Swagger keeps only `bearerAuth` (pair contract 5.7). It changes E01-REQ-129, 131, 132, 133 and 151.
- Decision: 2026-12-23 — Amit and Lihi asked for the fixes of a second review (pair contract 5.8): refresh tokens are stored as SHA-256 hashes, newest last, and logout answers 204. It changes E01-REQ-34, 132 and 136.

# Movie Reviews API

A REST API for a movie catalog with reviews, ratings and user permissions. It is built with Node.js 22, Express 5, TypeScript, MongoDB through Mongoose, JWT access and refresh tokens, bcrypt, zod and Swagger (OpenAPI), and tested with Jest, supertest and a local MongoDB.

This is a pair assignment. The work is split in two halves that touch different folders:

- **Half A (Amit):** the project skeleton and shared contract, register, login, refresh and logout with JWT access and refresh tokens, roles, reviews and the rating totals, Swagger UI at `/api-docs` with its docs-parity test, and this README.
- **Half B (partner):** movies (CRUD, search, filters, sort, paging), admin user routes, the seed script and CI.

Status of this README: everything marked **Half A** runs and is tested in this repository today. Everything marked **Half B (partner)** is the partner's work. It is listed with its endpoint or artifact so the map is complete, and it is not claimed as working here until the partner's branch is merged.

## Contents

- [Run it](#run-it)
- [Requirement map](#requirement-map)
- [Design decisions](#design-decisions)
- [API overview](#api-overview)
- [Project structure and layering](#project-structure-and-layering)
- [Testing](#testing)
- [Pair split](#pair-split)
- [Demo script](#demo-script)
- [Submission](#submission)

## Run it

Requirements: Node.js 22.12 or newer, npm, and a MongoDB on your machine (the tests and the server both use one).

### Install MongoDB

Install [MongoDB Community Edition](https://www.mongodb.com/docs/manual/installation/) and start it, so that it listens on `localhost:27017` (the default). To look at the data, open the free MongoDB Compass app and connect to `mongodb://localhost:27017`. Docker works too: `docker run -d --name movie-reviews-mongo -p 27017:27017 mongo:8`.

### Install and test

```bash
git clone https://github.com/amithevion/web-course-assignment-1 movie-reviews-api
cd movie-reviews-api
npm ci
npm test
```

`npm test` compiles the project with `tsc`, then runs the unit, integration and API suites with Jest (`--runInBand`, one test file at a time) and prints the line coverage of `src/`. The tests read `.env.test` (committed, test values only) through the root `jest.setup.ts`, so no `.env` file is needed, but the MongoDB at its `MONGO_URI` must be running. They use the database `movie-reviews-test` and empty it before and after each test, so never point `MONGO_URI` at data you want to keep. The tests start no database of their own and need no network access beyond `localhost`.

### Other checks

```bash
npm run lint               # ESLint
npm run typecheck          # tsc --noEmit
npm run format             # Prettier, writes files
```

The HTML coverage report that `npm test` writes is `coverage/lcov-report/index.html`. The scripts `npm run test_auth`, `npm run test_review` and `npm run test_user` run one test file each (`src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts`); those files arrive with the test restructure, so until then the scripts report that no tests were found.

### Configure and start the server

1. Start your MongoDB (see Install MongoDB above). A MongoDB Atlas URI works too: put it in `MONGO_URI`.
2. Copy the example environment file and set the secrets:

   ```bash
   cp .env.example .env
   openssl rand -hex 64     # paste the output as ACCESS_TOKEN_SECRET in .env
   openssl rand -hex 64     # run again and paste a different value as REFRESH_TOKEN_SECRET
   ```

3. Start the server:

   ```bash
   npm run devstart                  # development: nodemon runs src/server.ts through ts-node
   # or, compiled:
   npm start                         # tsc to dist/ (CommonJS), then node dist/src/server.js
   npx tsc                           # only the compile step
   ```

The API listens on `http://localhost:3000` (set `PORT` to change it). The routes have no version prefix: `GET /`, `/health`, `/auth/*`, `/users/*`, `/reviews*` and `/movies*`, as in the lectures. `src/app.ts` exports a promise that connects MongoDB first and then resolves with the Express app (the server and the tests import it as `appPromise`); `src/server.ts` listens once it resolves. If MongoDB cannot be reached, the error is logged and the promise rejects, so the server stops with an error. Settings are read from `.env` by `dotenv.config({ quiet: true })` at the top of `src/app.ts`, and each module reads `process.env.<NAME>` where it needs a value; there is no config module and no startup check, so a missing secret shows up as an error when a token is signed. The tests read `.env.test` instead (see Testing).

| Variable                        | Required | Default | Meaning                                                                       |
| ------------------------------- | -------- | ------- | ----------------------------------------------------------------------------- |
| `MONGO_URI`                     | yes      | none    | MongoDB connection string                                                     |
| `ACCESS_TOKEN_SECRET`           | yes      | none    | HS256 secret that signs access tokens, from `openssl rand -hex 64`            |
| `REFRESH_TOKEN_SECRET`          | yes      | none    | HS256 secret that signs refresh tokens, a different value from the access one |
| `PORT`                          | no       | `3000`  | HTTP port                                                                     |
| `TOKEN_EXPIRATION`              | yes      | none    | Access token lifetime, for example `15m` or `1h`                              |
| `REFRESH_TOKEN_EXPIRATION`      | yes      | none    | Refresh token lifetime, for example `7d` or `30d`                             |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | no       | none    | Used only by the seed script to create the admin                              |

Passwords are hashed with `bcrypt.genSalt(10)` and `bcrypt.hash`; the cost is not configurable.

### Seed data (Half B)

```bash
npx ts-node scripts/seed.ts
```

The seed script (`scripts/seed.ts`) is the partner's. It creates the admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, and sample movies. The partner's branch adds the file together with a `seed` entry in the `scripts` of `package.json` (it runs the command above) and the `scripts` folder in the `include` of `tsconfig.json`; neither exists here yet, so the command does not work until that is merged. The partner will document it in `docs/catalog-admin.md`, which Half B adds. Because the seed script never builds the app, it must call both `registerHalfAPorts()` from `src/services/register_ports.ts` and Half B's `registerHalfBPorts()` from `src/services/register_half_b_ports.ts` before it deletes movies or users, so that the real review cascade and the real movie ratings are used (pair contract 3.5).

### Swagger UI

Swagger UI is served at `http://localhost:3000/api-docs` (it redirects to `/api-docs/`) and the OpenAPI document at `http://localhost:3000/api-docs.json`. Both need no token and work today; they are Half A's (`src/docs/`). Swagger UI is themed with the colors of `DESIGN.md` and loads every script, style and font from this server, so it works offline.

1. Open `/api-docs`. The operations are grouped by tag in journey order: System, Auth, Movies, Reviews, Users.
2. Call `POST /auth/register` once, then `POST /auth/login`, copy `accessToken` from the response, click **Authorize** and paste it in the `JWT` box as `JWT <token>` (the word `JWT`, a space, then the token). The token is held only for the open page, as in a real client app: after a reload, click **Authorize** again. It lasts 15 minutes by default. `POST /auth/refreshToken` and `POST /auth/logout` use the other box, `RefreshJWT`: paste `JWT <refreshToken>` there. The server reads the token as the second word of the `Authorization` header, so another first word such as `Bearer` also works from curl; Swagger UI documents only the `JWT` form the lectures use.
3. Open any operation, click **Try it out** and **Execute**. Every operation has an example, so nothing needs typing.

The document is built from the operations that `registerDoc` registered (one call beside each route line), each time it is requested, so a route appears as soon as its owner adds it. Half A's twelve API routes are all documented (the two docs routes are not listed in their own document); the Movies tag stays empty until Half B adds the movie routes. `src/tests/api/docs-parity.test.ts` fails when an Express route has no operation or an operation has no route, and `src/tests/api/docs-examples.test.ts` fails when an operation lacks a request or a success response example.

## Requirement map

The requirement ids A-01 to A-16 are the numbered items of the assignment brief, transcribed in `_bmad-output/initiative-movie-reviews-api/assignment-requirements.md`. The **Owner** column says who built the part. For a Half A row, every file named in the last column exists and is checked by `src/tests/unit/readme-map.test.ts`. Paths of the partner's files are not checked in this repository; they are checked when both halves are integrated.

| ID   | Requirement                                                                                             | Endpoint or artifact                                                                                                                                                                                                                                                                    | Owner                     | Tests or evidence                                                                                                                                                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-01 | REST API for movies and reviews                                                                         | The 22 routes under [API overview](#api-overview), mounted at `/`, `/auth`, `/users`, `/reviews` and `/movies` with no prefix                                                                                                                                                           | Half A + Half B (partner) | `src/tests/api/app.test.ts`, `src/tests/api/health.test.ts`                                                                                                                                                                                                                                                   |
| A-02 | Movie management: add, edit, delete, search, details; title, year, genre, director, actors, description | Half B: `POST /movies`, `PUT /movies/{id}`, `DELETE /movies/{id}`, `GET /movies` (search and filters), `GET /movies/{id}`; shape fixed in `src/models/movie_model.ts`                                                                                                                   | Half B (partner)          | Partner's `src/tests/api/movies*.test.ts`                                                                                                                                                                                                                                                                     |
| A-03 | Review management: add, edit, delete, show; numeric rating and text                                     | `GET /reviews` (with `?movie=` and `?user=`), `POST /reviews`, `GET`, `PUT` and `DELETE /reviews/{id}`                                                                                                                                                                                  | Half A                    | `src/tests/api/reviews-create.test.ts`, `src/tests/api/reviews-read.test.ts`, `src/tests/api/reviews-update.test.ts`, `src/tests/api/reviews-delete.test.ts`, `src/tests/api/users-me-reviews.test.ts`                                                                                                        |
| A-04 | Movie details show the number of reviews                                                                | `rating.count` in `GET /movies/{id}` (Half B serves the movie); the count is kept by the review code through the `MovieRatings` port                                                                                                                                                    | Half A + Half B (partner) | `src/tests/api/reviews-create.test.ts`, `src/tests/integration/ratings-consistency.test.ts`                                                                                                                                                                                                                   |
| A-05 | Average rating and number of reviews                                                                    | `rating.average` and `rating.count`, stored on the movie and updated atomically by the review code                                                                                                                                                                                      | Half A + Half B (partner) | `src/tests/integration/reviews-controller.test.ts`, `src/tests/integration/ratings-consistency.test.ts`, `src/tests/integration/review-cascade.test.ts`                                                                                                                                                       |
| A-06 | User management with a permission system                                                                | Roles `user` and `admin`; `authenticate`, `authorize`, `isOwnerOrAdmin`, `UserAdmin`; Half B builds the admin routes `GET /users`, `PUT /users/{id}/role`, `DELETE /users/{id}` on them                                                                                                 | Half A + Half B (partner) | `src/tests/api/auth-middleware.test.ts`, `src/tests/api/reviews-update.test.ts`, `src/tests/integration/user-admin.test.ts`                                                                                                                                                                                   |
| A-07 | Node.js, Express, TypeScript                                                                            | `package.json`, `tsconfig.json`, `jest.config.ts`, `src/app.ts`, `src/server.ts`; `npm run typecheck` and `npx tsc`                                                                                                                                                                     | Half A                    | `src/tests/api/app.test.ts`, `src/tests/api/health.test.ts`                                                                                                                                                                                                                                                   |
| A-08 | MongoDB through Mongoose                                                                                | `src/models/user_model.ts`, `src/models/review_model.ts`, `src/models/movie_model.ts`, the connection in `src/app.ts`                                                                                                                                                                   | Half A + Half B (partner) | `src/tests/api/app.test.ts`, `src/tests/integration/user-model.test.ts`, `src/tests/integration/reviews-model.test.ts`, `src/tests/integration/movie-schema.test.ts`                                                                                                                                          |
| A-09 | Separation of concerns                                                                                  | Routes, controllers (extending `BaseController`), models, with shared services; see [layering](#project-structure-and-layering)                                                                                                                                                         | Half A                    | `src/tests/unit/layering.test.ts`, `src/tests/integration/reviews-controller.test.ts`                                                                                                                                                                                                                         |
| A-10 | REST interface documented with Swagger                                                                  | Swagger UI at `/api-docs` and the OpenAPI document at `/api-docs.json`, built from the operations that `registerDoc` registers with examples (Half A's twelve today; Half B's routes appear when it adds them); `src/tests/api/docs-parity.test.ts` fails when a route has no operation | Half A                    | `src/tests/api/docs.test.ts`, `src/tests/api/docs-parity.test.ts`, `src/tests/api/docs-examples.test.ts`, `src/tests/unit/docs-parity.test.ts`, `src/tests/unit/register-doc.test.ts`, `src/tests/unit/route-files.test.ts`, `src/tests/unit/route-docs.test.ts`, `src/tests/unit/reviews-route-docs.test.ts` |
| A-11 | User management with JWT                                                                                | `POST /auth/register`, `POST /auth/login`, `POST /auth/refreshToken`, `POST /auth/logout`, `GET /users/me`; access token sent as `Authorization: JWT <token>` and checked on every protected route                                                                                      | Half A                    | `src/tests/api/auth-register.test.ts`, `src/tests/api/auth-login.test.ts`, `src/tests/api/auth-refresh.test.ts`, `src/tests/api/auth-logout.test.ts`, `src/tests/api/auth-middleware.test.ts`, `src/tests/unit/auth-controller.test.ts`                                                                       |
| A-12 | Unit, integration and API tests, with TDD                                                               | `src/tests/unit`, `src/tests/integration`, `src/tests/api`, helpers in `src/tests/helpers`; see [Testing](#testing)                                                                                                                                                                     | Half A + Half B (partner) | `src/tests/integration/user-service.test.ts`, `src/tests/integration/review-cascade.test.ts`, `src/tests/api/users-me.test.ts`                                                                                                                                                                                |
| A-13 | Git and GitHub, frequent commits                                                                        | `git log`: small conventional commits on one branch per story, merged by pull request; plans record the order                                                                                                                                                                           | Half A + Half B (partner) | `_bmad-output/initiative-movie-reviews-api/sprint-plan-half-a.md`                                                                                                                                                                                                                                             |
| A-14 | Orderly structure, error handling, validation, separated components                                     | `src/common/send_error.ts`, the middleware in `src/common/`, zod schemas in `src/schemas/`, one [error shape](#error-shape) (`sendError`)                                                                                                                                               | Half A                    | `src/tests/unit/errors-and-handler.test.ts`, `src/tests/unit/auth-schemas.test.ts`, `src/tests/unit/review-schemas.test.ts`, `src/tests/api/app.test.ts`                                                                                                                                                      |
| A-15 | Submission: pairs, names and IDs, public repository link, video link                                    | The [Submission](#submission) section of this README, and the [demo script](#demo-script) for the video                                                                                                                                                                                 | Half A                    | `README.md`                                                                                                                                                                                                                                                                                                   |
| A-16 | Open details decided by us                                                                              | The [Design decisions](#design-decisions) section; each decision is pinned by a test                                                                                                                                                                                                    | Half A + Half B (partner) | `src/tests/api/reviews-create.test.ts`, `src/tests/api/reviews-update.test.ts`, `src/tests/api/auth-register.test.ts`                                                                                                                                                                                         |

## Design decisions

The assignment leaves these open on purpose. Each line is the decision we took, and the test or file that pins it.

- **Permissions.** Reads are public: every `GET` for movies and reviews (`GET /reviews`, with or without `?movie=` or `?user=`) needs no token, and so does `GET /reviews/{id}`; only `GET /users/me` (your profile) needs one. Every create, update and delete needs a valid token (401 without). Changing a movie or a review is allowed to its creator or author and to an admin (403 for anyone else). Listing users, changing a role and deleting a user are admin-only. Registration always gives the role `user`; the admin is created by the seed script from `.env`. Tests: `src/tests/api/auth-middleware.test.ts`, `src/tests/api/reviews-update.test.ts`, `src/tests/api/reviews-delete.test.ts`.
- **Creator stored.** Yes. A movie stores `createdBy` (the user who added it) and a review stores its `user`; responses are the stored documents, so both are id strings, never a name, the email or the password hash. Deleting a user deletes their reviews (see Cascades). Tests: `src/tests/integration/reviews-controller.test.ts`, `src/tests/integration/movie-schema.test.ts`.
- **One review per movie.** A user can review a movie once. A second review answers 400 "You have already reviewed this movie." The unique index on `{ movie, user }` enforces it, including under concurrent requests. To change an opinion, edit the review. Tests: `src/tests/api/reviews-create.test.ts`, `src/tests/api/reviews-race.test.ts`.
- **Rating scale.** A whole number from 1 to 5, with review text of 1 to 2000 characters. The movie stores `ratingCount` and `ratingSum`, and `averageRating` is their quotient (`null` with no reviews). Totals change by atomic deltas in one place (the review code), so they always equal what the reviews say. Tests: `src/tests/unit/review-schemas.test.ts`, `src/tests/integration/ratings-consistency.test.ts`.
- **Cascades.** Deleting a movie deletes its reviews. Deleting a user deletes their reviews and corrects the totals of every movie they had reviewed. There are no transactions (a standalone MongoDB has none); each step is ordered so a failure leaves totals that `recalculateRating` can rebuild, and a failed delta falls back to that rebuild. Tests: `src/tests/integration/review-cascade.test.ts`, `src/tests/integration/reviews-controller.test.ts`.
- **Passwords and tokens.** Passwords are 8 to 72 characters (and at most 72 bytes, the bcrypt limit) with a letter and a digit and are stored only as bcrypt hashes. Login answers an unknown email, a wrong password and a password over 72 bytes with the same 400 `bad email or password`; a missing or malformed field is a 400 from the validator with its own text (for example `Password is required.` or `Email must be a valid email address.`). Login returns `{ accessToken, refreshToken }`: a short-lived access token (HS256 JWT, claims `{ _id }`, `TOKEN_EXPIRATION`, default 15 minutes) and a refresh token (its own secret, `REFRESH_TOKEN_EXPIRATION`, default 7 days, with a unique id). Send the access token as `Authorization: JWT <token>`. No token answers 401 `Unauthorized`; an invalid or expired one answers 403 with the jwt error text; every request re-reads the user, so a deleted user or a changed role takes effect at once. Each login stores its refresh token on the user in an array (one per device) that no response shows. Login and refresh drop tokens that expired more than a minute ago, and the array keeps at most 10 tokens, so an eleventh device drops the token with the oldest issue time (`iat`), not the first array entry. A refresh replaces its token in place, so a device that logged in first but refreshed recently is not the one dropped. The dropped device's next refresh is treated as reuse and signs out all of the user's devices (the lecture's reuse rule). `POST /auth/refreshToken` takes the refresh token as `Authorization: JWT <refreshToken>` (no body), puts the new one at the old token's index (`indexOf`, replaced in place) and returns the new pair. If a token that is no longer stored is sent again, it may have been stolen: every refresh token of that user is cleared and the answer is 400. `POST /auth/logout` removes the refresh token sent the same way (200, empty body) and leaves the user's other devices signed in; a signed token that is no longer stored is treated as reuse (all of that user's refresh tokens cleared, 403); the access token lasts until it expires. Register returns the saved user document (200) with no tokens. These steps are the lecture's (`findById`, `includes`, `indexOf`, `splice` on logout, `save`); because two requests could both find the same token before either saves, the user schema has `optimisticConcurrency`, so the second `save()` fails with a `VersionError` and is run again on the fresh document, where the token is gone and counts as reuse: a refresh token works once even when two requests race. Tests: `src/tests/api/auth-login.test.ts`, `src/tests/api/auth-refresh.test.ts`, `src/tests/api/auth-logout.test.ts`, `src/tests/api/auth-middleware.test.ts`, `src/tests/integration/refresh-token-store.test.ts`.
- **Check order and ids.** For one request: route, token, input, resource exists, permission, conflict. A malformed id answers 400, a missing resource 404 before 403. Ids are 24-character hex strings; documents carry them as `_id`.
- **Lists.** A list is a plain JSON array of the stored documents, with no paging, newest first. `GET /reviews` takes `?movie=<id>` and `?user=<id>` (a `?movie=` that matches no movie is a 404, an empty result is `[]`). Half B's movie list is a plain array too, filtered by query parameters (pair contract 3.7).
- **Half B decisions** (movie duplicate rule, search and filter behavior, admin self-protection) are the partner's. Half B adds `docs/catalog-admin.md` to describe them; it is not in this repository yet.

## API overview

There is no `/api/v1` prefix: every route is at the root or under its resource name. **Auth** says what the caller needs: Public (nothing), Refresh token (the refresh token as `Authorization: JWT <refreshToken>`, no body), Token (any logged-in user, with an access token as `Authorization: JWT <token>`), Owner or admin (token, and the caller must own the resource or be admin), Admin (token with role `admin`).

| Method | Path                 | Auth           | Owner            | What it does                                                                   |
| ------ | -------------------- | -------------- | ---------------- | ------------------------------------------------------------------------------ |
| GET    | `/`                  | Public         | Half A           | The text `Movie Reviews API`                                                   |
| GET    | `/health`            | Public         | Half A           | Service status and database state (503 when the database is down)              |
| POST   | `/auth/register`     | Public         | Half A           | Create an account; 200 with the saved user and no token                        |
| POST   | `/auth/login`        | Public         | Half A           | Log in; 200 with `accessToken` and `refreshToken`                              |
| POST   | `/auth/refreshToken` | Refresh token  | Half A           | Swap a refresh token for a new pair (single use); failures are 400             |
| POST   | `/auth/logout`       | Refresh token  | Half A           | Invalidate one refresh token; 200 with an empty body; failures are 403         |
| GET    | `/users/me`          | Token          | Half A           | The caller's profile                                                           |
| GET    | `/reviews`           | Public         | Half A           | Reviews, newest first; filter with `?movie=<id>` and `?user=<id>`              |
| POST   | `/reviews`           | Token          | Half A           | Review a movie (body `{ movie, rating, text }`; one per user, 400 on a second) |
| GET    | `/reviews/{id}`      | Public         | Half A           | One review                                                                     |
| PUT    | `/reviews/{id}`      | Owner or admin | Half A           | Edit rating or text                                                            |
| DELETE | `/reviews/{id}`      | Owner or admin | Half A           | Delete a review; 204, and the movie's totals follow                            |
| GET    | `/api-docs`          | Public         | Half A           | Swagger UI (redirects to `/api-docs/`)                                         |
| GET    | `/api-docs.json`     | Public         | Half A           | The OpenAPI document                                                           |
| GET    | `/movies`            | Public         | Half B (partner) | Search and filter the catalog (plain array, query parameters)                  |
| POST   | `/movies`            | Token          | Half B (partner) | Add a movie                                                                    |
| GET    | `/movies/{id}`       | Public         | Half B (partner) | Movie document with `ratingCount` and `averageRating`                          |
| PUT    | `/movies/{id}`       | Owner or admin | Half B (partner) | Edit a movie                                                                   |
| DELETE | `/movies/{id}`       | Owner or admin | Half B (partner) | Delete a movie and its reviews                                                 |
| GET    | `/users`             | Admin          | Half B (partner) | List users (plain array)                                                       |
| PUT    | `/users/{id}/role`   | Admin          | Half B (partner) | Change a user's role                                                           |
| DELETE | `/users/{id}`        | Admin          | Half B (partner) | Delete a user and their reviews                                                |

The file `request.rest` at the root has one request per route (for the VS Code REST Client), as the lectures show. Routes return the stored documents: `_id` and `__v` stay, and the password hash and refresh tokens never leave.

Half A: 14 routes. Half B: 8 routes. `src/tests/unit/readme-map.test.ts` checks that this table and the routes registered in the OpenAPI registry agree (the two docs routes are in the table but, by design, not in the document). `src/tests/api/docs-parity.test.ts` checks the table's promise the other way: every route of the running app is in the document.

### Error shape

Every error a handler answers has the same body, built by `sendError` (`src/common/send_error.ts`, lecture 02 A s21), and no response contains a stack trace or a password hash:

```json
{ "status": "fail", "message": "Rating must be a whole number from 1 to 5." }
```

| Status | When                                                                                                                                         |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | Invalid body, query or path parameter; duplicate email, review or movie; login failure; refresh failure; any error a handler catches         |
| 401    | No token on a protected route: the plain text `Unauthorized` (`res.sendStatus(401)`), not JSON                                               |
| 403    | A bad or expired token: the jwt error text (`jwt expired`, `invalid signature`), not JSON; or not the owner and not an admin; logout failure |
| 404    | Missing resource or unknown route                                                                                                            |
| 500    | Anything no handler caught: "Something went wrong. Try again."                                                                               |

There is no 409 and no error `code`: a duplicate is a 400.

## Project structure and layering

```text
src/
  app.ts                  exports the promise (appPromise): connects MongoDB, then resolves with the Express app
  server.ts               waits for appPromise and listens
  routes/                 auth_, user_, review_, health_, docs_route.ts and index.ts (Half A); movie_route.ts (Half B, empty)
  controllers/            base_controller.ts (generic CRUD over a Mongoose model, createController), auth_, user_, review_, health_controller.ts
  models/                 user_model.ts, review_model.ts, movie_model.ts (default exports User, Review, Movie; interfaces IUser, IReview, IMovie)
  schemas/                request and response schemas: auth_schemas.ts, review_schemas.ts
  services/               shared logic: token_service (access and refresh tokens), user_service (users, bcrypt, stored refresh tokens), review_service (rating totals, cascade), register_ports
  common/                 the middleware (auth_middleware.ts: authenticate, authorize, isOwnerOrAdmin; validate.ts, error_handler.ts, not_found.ts), send_error.ts (sendError), registerDoc (OpenAPI registration), OpenAPI registry, object id, messages
  contracts/              shared types, zod schemas and ports (pair contract)
  docs/                   Half A: OpenAPI document, docs-parity and examples checks, Swagger theme
  tests/                  unit/ integration/ api/ helpers/, all *.test.ts
```

This is the layout the course lectures teach: `app` builds the server, `routes` do the URL routing, `controllers` handle requests and responses, `models` hold the Mongoose schemas. Each layer imports only the layer below it:

```text
routes -> controllers -> models
```

- **Routes** (`*_route.ts`, each `const router = express.Router()` ending in `export = router`) are one `router.<verb>(path, [authenticate,] [validate(...),] controller.method.bind(controller))` line per route, as in the lectures. `registerDoc({...})` beside each line registers its OpenAPI operation (Swagger, an addition the lectures do not show); it never touches the router, and `src/tests/unit/route-files.test.ts` fails when a route has no operation, an operation has no route, the bearer security and `authenticate` disagree, `auth: 'admin'` and `authorize('admin')` disagree, or a schema passed to `validate(...)` is not the same object given to `registerDoc` (it does not compare summaries, tags, responses or examples). `routes/index.ts` holds the `GET /` router. They import only controllers, `common/` (the middleware), `contracts/` and `schemas/` (the Swagger router also reads `src/docs`). They never import a service or a model.
- **Controllers** extend the generic `BaseController<T>`, which holds a Mongoose `Model<T>` and gives it `getAll`, `getById`, `post`, `update` and `del`; `createController(Model)` builds one for a plain model, and a resource's controller extends it and overrides what differs. `ReviewController` checks the movie exists, enforces author-or-admin and moves the rating totals; `UserController` answers `/users/me` with the user document (the schema keeps the hash and the tokens out); the auth controller is four plain functions (`register`, `login`, `logout`, `refresh`). Handlers are `(req: Request, res: Response)`, catch their own errors and answer with `sendError`, and read `req.params`, `req.query` and `req.body`, which the `validate` middleware has already replaced with the parsed values. They never import a route.
- **Services** hold only shared logic that a controller cannot hold cleanly: token helpers, user lookup and creation, the rating totals and the review cascade. They never import Express.
- **Models** hold schemas and indexes. There is no repository layer: controllers and services call the models.
- **Ports** are the only link between Half A and Half B at run time: `MovieRatings` (Half B implements, the review code calls) and `ReviewCascade` (Half A implements, movie delete and user delete call). `registerHalfAPorts()` registers Half A's side; the app promise calls it once MongoDB is connected, before it builds the app.

`src/tests/unit/layering.test.ts` enforces these rules: the folders of the layout, `BaseController` as the base of the users and reviews controllers, what routes may import, that nothing below the routes imports them, the `register_ports.ts` imports, and no import cycles inside `src/`.

## Testing

Tests run with Jest, ts-jest and supertest, and only files that end in `.test.ts` or `.spec.ts` under `src/` count. The settings are in `jest.config.ts` and hold only the lecture keys: `preset: "ts-jest"`, `testEnvironment: "node"`, `roots`, `testMatch`, a 10 second `testTimeout` and `setupFiles: ["./jest.setup.ts"]`. The root `jest.setup.ts` runs `dotenv.config({ path: ".env.test", quiet: true })` before every test file. Every test file shares the one database `movie-reviews-test` on your local MongoDB, so the files must run one after another: use `npm test`, whose script passes `--runInBand` (it also passes `--coverage`, which writes `coverage/lcov-report/index.html`, and `--detectOpenHandles --forceExit`). Plain `npx jest` runs the files in parallel and they would clean each other's data.

| Suite       | Folder                  | What it covers                                                                                                                | Database      |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Unit        | `src/tests/unit`        | Schemas, `package.json`, `tsconfig.json`, `.env.test`, error handler, `registerDoc`, route files, layering, docs, this README | none          |
| Integration | `src/tests/integration` | `BaseController`, controllers' rules, services, models, ports and cascades                                                    | local MongoDB |
| API         | `src/tests/api`         | Real HTTP through supertest on the app from `appPromise`: status codes, 401, 403, 400, 404                                    | local MongoDB |

Helpers in `src/tests/helpers` (they are replaced when the tests are restructured): `setupTestDb()` waits for `appPromise` and empties every collection before and after each test, `createUser()` returns a user and a token, `api()` wraps that app for supertest, `insertMovie()` adds a movie through the contract schema, `loginAs()` logs in through the API and returns the token pair. Jest itself sets `NODE_ENV=test`, so the app does not log requests during a run, and `jest.setup.ts` loads `.env.test` (test secrets made with `openssl rand -hex 64`, and `MONGO_URI=mongodb://localhost:27017/movie-reviews-test`). A variable that your shell already exports wins over `.env.test`, because `dotenv` never replaces a variable that is set. The app module also calls `dotenv.config()`, which fills only the variables that are still missing from `.env`.

The docs tests read documents that need no database, but they get the app from `appPromise`, which connects it. `src/tests/api/docs-parity.test.ts` lists the routes of the built app (from Express's router) and the operations of `/api-docs.json` and fails on either side when one has no match; the `/health` double mount is accepted and the docs routes are ignored. The comparison itself is a pure function, tested both ways in `src/tests/unit/docs-parity.test.ts`, and `src/tests/api/docs-parity-drift.test.ts` shows it failing on the real app. `src/tests/api/docs-examples.test.ts` fails when an operation lacks a success response example or a request example.

Tests are written first: each story's commits add the failing test before or together with the code, and the plan file of each story under `_bmad-output/` lists the order.

## Pair split

|         | Half A (Amit)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Half B (partner)                                                                                                                                                                                                                                                                                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes  | `/`, health, register, login, refreshToken, logout, `users/me`, five review routes, `/api-docs`, `/api-docs.json` (14)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | five movie routes, three admin user routes (8)                                                                                                                                                                                                                                                                                                                                        |
| Folders | Every file except Half B's: `src/app.ts`, `src/server.ts`, `src/common` (including the middleware), `src/contracts`, `src/models` (including `movie_model.ts`), `src/services` (including `register_ports.ts`), `src/schemas` (`auth_schemas.ts`, `review_schemas.ts`), `src/controllers` (`base_controller.ts`, `auth_controller.ts`, `user_controller.ts`, `review_controller.ts`, `health_controller.ts`), `src/routes` (`auth_route.ts`, `user_route.ts`, `review_route.ts`, `health_route.ts`, `docs_route.ts`, `index.ts`), `src/docs`, `README.md`, `jest.config.ts` and the other root config files | `src/routes/movie_route.ts`, the three admin route lines at the end of `src/routes/user_route.ts` (added through a PR Half A approves), `src/controllers/movie_controller.ts`, `src/schemas/movie_schemas.ts`, `src/schemas/admin_schemas.ts`, `src/services/movie_service.ts`, `src/services/register_half_b_ports.ts`, their tests, `scripts/`, `.github/`, `docs/catalog-admin.md` |
| Also    | Test helpers, rating totals, review cascade, Swagger theme, docs-parity and examples tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Search and filters, movie delete, seed script, CI                                                                                                                                                                                                                                                                                                                                     |

The halves meet only through the shared files in `src/contracts` and two ports. The full agreement, with signatures, mount paths and the rules for stubs, is the [pair contract](_bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md) (version 5.0).

Two rules from the contract matter when the halves are integrated:

- Until the partner registers the real `MovieRatings`, the registry returns a default that works on the `movies` collection with the same atomic update. Until Half A registers `ReviewCascade`, the registry returns a stub that deletes nothing.
- Code that uses a port must call `getReviewCascade()` or `getMovieRatings()` at the moment it needs it, never store the result at import time, or it keeps the stub forever.

## Demo script

Use this for the required video. Parts 1 and 2 work with this repository alone. Part 3 needs the partner's half (movies, admin, seed). Say each expected result out loud.

Setup: MongoDB running, `.env` created, then `npm run devstart` in one terminal. In another terminal:

```bash
BASE=http://localhost:3000
```

### Part 0: tests and quality (about 1 minute)

1. Run `npm test` and show the three suites passing, which also prints the line coverage of `src/`.
2. Run `npm run lint` and `npm run typecheck`; both exit 0.

### Part 1: accounts, tokens and errors (Half A)

3. Index and health: `curl -s $BASE/` prints `Movie Reviews API`; `curl -s $BASE/health` gives `{"status":"ok","database":"connected"}`.
4. Register: `curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"name":"Dana","email":"dana@example.com","password":"Passw0rd!x"}'` gives 200 with the stored user document (`_id`, role `user`, `__v`, no password hash) and no token: register only creates the account.
5. Duplicate: run the same command again. Expect 400 `{"status":"fail","message":"user already registered"}`.
6. Validation: register with `"password":"short"`. Expect 400 `{"status":"fail","message":...}` that says the password rule.
7. Login and keep both tokens (`accessToken` lasts 15 minutes, `refreshToken` 7 days):

   ```bash
   LOGIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"dana@example.com","password":"Passw0rd!x"}')
   field() { node -pe "JSON.parse(require('fs').readFileSync(0, 'utf8')).$1"; }
   ACCESS=$(echo "$LOGIN" | field accessToken)
   REFRESH=$(echo "$LOGIN" | field refreshToken)
   ```

8. Wrong password: login with another password. Expect 400 `bad email or password` (the same message as for an unknown email).
9. Profile with the access token: `curl -s $BASE/users/me -H "Authorization: JWT $ACCESS"` gives the user document. Without the header: 401 with the text `Unauthorized`. With a broken token (`JWT abc`): 403 with `jwt malformed`.
10. My reviews: `curl -s "$BASE/reviews?user=<_id from step 4>"` gives `[]`, a plain array with no paging.
11. Refresh: keep the old token (`OLD=$REFRESH`), then `curl -s -X POST $BASE/auth/refreshToken -H "Authorization: JWT $OLD"` gives 200 with a new `accessToken` and `refreshToken` (set `ACCESS` and `REFRESH` from the response as in step 7). There is no body. A refresh token works once.
12. Reuse: send `$OLD` to `/auth/refreshToken` again. Expect 400 `invalid request`. The server treats a used token as stolen and clears all of Dana's refresh tokens, so sending the newest `$REFRESH` now gives 400 too.
13. Logout: log in again (step 7), then `curl -s -i -X POST $BASE/auth/logout -H "Authorization: JWT $REFRESH"` gives 200 with an empty body. Sending the same token to `/auth/refreshToken` gives 400, and sending it to `/auth/logout` again gives 403 (reuse clears all of the user's refresh tokens). The access token still works until it expires.
14. Edge paths: `curl -s $BASE/reviews/abc` gives 400 `id must be a valid id.`; `curl -s $BASE/nope` gives 404 in the same `{status, message}` shape; `curl -s $BASE/api/v1/health` is a 404, because there is no `/api/v1` prefix.

### Part 2: Swagger UI (Half A)

15. Open `http://localhost:3000/api-docs` (it redirects to `/api-docs/`). Point out the themed page, the tags in order (System, Auth, Movies, Reviews, Users) and the lock icons on protected operations. The Movies tag is empty until Half B's routes land. `curl -s localhost:3000/api-docs.json` returns the same document the page loads.
16. Click Authorize, paste `JWT $ACCESS` (step 7) into the `JWT` box, then open `GET /users/me`, click Try it out and Execute: 200 with Dana's profile. Reload the page: the lock is open again and Authorize is needed once more, because Swagger UI does not keep the token across reloads. The same requests, one per route, are in `request.rest`.

### Part 3: catalog, reviews and administration (needs Half B)

17. Seed: stop the server, run Half B's seed script, then `npm run devstart` and open `http://localhost:3000/api-docs` again. The Movies tag now lists its five routes.
18. Log in as the seeded admin (`ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`) with `POST /auth/login`, copy `accessToken`, click Authorize and paste it.
19. Browse: `GET /movies?genre=Drama` (A-02, a plain array). Open one movie with `GET /movies/{id}` and show `ratingCount` and `averageRating` (A-04, A-05). Copy that movie's `_id` as `MOVIE`.
20. Review as Dana (curl or Swagger with Dana's access token): `curl -s -X POST $BASE/reviews -H "Authorization: JWT $ACCESS" -H 'Content-Type: application/json' -d "{\"movie\":\"$MOVIE\",\"rating\":4,\"text\":\"Great pacing.\"}"` gives 201 with the stored review. List the movie's reviews with `curl -s "$BASE/reviews?movie=$MOVIE"`. Read the movie again: the count is up by one and the average changed.
21. One review per movie: send the same request again. Expect 400 "You have already reviewed this movie."
22. Validation: send `"rating":6`. Expect 400 "Rating must be a whole number from 1 to 5."
23. Edit: `PUT $BASE/reviews/{id}` with `{"rating":5}` gives 200; the movie's average updates again.
24. Permissions: with no token, `PUT $BASE/movies/{id}` gives 401 `Unauthorized`. With Dana's access token on a movie she did not create, expect 403. With Dana's access token, `GET $BASE/users` gives 403.
25. Moderation as admin: delete Dana's review with `DELETE $BASE/reviews/{id}` (204) and show the rating drop back. Promote a user with `PUT $BASE/users/{id}/role`, then delete a spam account with `DELETE $BASE/users/{id}` (204). Show that its reviews are gone and the affected movies' counts and averages are correct.
26. Finish by showing the [requirement map](#requirement-map) and the commit history (`git log --oneline`).

## Submission

Fill in before submitting (the assignment asks for one file with these details and a video link):

- Partner A: Amit, ID: `<to be filled in>`
- Partner B: `<name to be filled in>`, ID: `<to be filled in>`
- Public GitHub repository: https://github.com/amithevion/web-course-assignment-1
- Video (tests running and Swagger): `<link to be filled in>`

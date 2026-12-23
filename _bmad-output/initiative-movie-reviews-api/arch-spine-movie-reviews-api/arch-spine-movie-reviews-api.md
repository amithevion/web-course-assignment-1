---
title: "Movie Reviews REST API — Architecture Spine"
template: arch-spine
label: "Architecture Spine"
version: 1.1.0
status: final
created: 2026-12-17
updated: 2026-12-19
stakes: internal (graded university assignment)
sources:
  - ../prd-movie-reviews-api/prd-movie-reviews-api.md
  - ../brief-movie-reviews-api/brief-movie-reviews-api.md
  - "npm registry (versions checked 2026-12-17)"
---

# Movie Reviews REST API — Architecture Spine

## Table of Contents

- [Context and inherited invariants](#context-and-inherited-invariants) — PRD links, OKR bounds
- [Coupling radar](#coupling-radar) — cross-epic signals
- [Design paradigm and boundaries](#design-paradigm-and-boundaries) — layered modular monolith, dependency flow
- [Invariants and decisions](#invariants-and-decisions) — AD-1 to AD-15
- [Consistency conventions](#consistency-conventions) — naming, formats, errors, config
- [Stack](#stack) — pinned versions
- [Structural seed and operations](#structural-seed-and-operations) — folders, environments, **ERD data model**
- [Contract index](#contract-index) — API surface and where contracts live
- [Capability map](#capability-map) — epic to module to AD
- [Explicitly deferred decisions](#explicitly-deferred-decisions)
- [Open questions](#open-questions)

## Context and inherited invariants

Driving documents: [initiative](../initiative-movie-reviews-api.md) and [PRD](../prd-movie-reviews-api/prd-movie-reviews-api.md). Greenfield; no existing code. For file ownership, folder paths and module boundaries between the two partners, the [pair contract](../pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md) wins over the scaffold and capability map below.

Bounds this spine must clear:

| PRD item | Passable / Good | Architectural consequence |
|---|---|---|
| Clone to green (OKR-2) | ≤ 3 commands / `npm ci && npm test` | Tests use a local MongoDB (`npm ci`, a running `mongod`, `npm test`), no native builds (AD-9, AD-12) |
| Docs coverage (OKR-3) | 100% routes / with examples | One route definition feeds Express and OpenAPI (AD-11) |
| Test coverage (OKR-4) | 70% / 80% | Services free of Express, repositories injectable (AD-1, AD-9) |
| Edge-path tests (OKR-5) | 401 / 401+403+400 | Central auth and error mapping (AD-3, AD-4, AD-5) |
| Rating correctness (OKR-6) | 0 mismatches | One owner for rating writes, atomic updates (AD-6) |

Invariants inherited by handle: public reads (INV-1), authenticated writes (INV-2), owner or admin (INV-3), one review per movie (INV-4), rating consistency (INV-5), error shape (INV-6), password secrecy (INV-7), no hash exposure (INV-8), validate first (INV-9), self-registered role (INV-10), docs parity (INV-11), hermetic tests (INV-12).

Shared nouns used verbatim: User, Role, AccessToken, Movie, Genre, Review, RatingSummary, ErrorResponse, Page.

## Coupling radar

Swept from every "Saved for this epic" note in the PRD:

| Signal | Epics touched | Settled by |
|---|---|---|
| Auth and session model (JWT expiry, seeded admin, role checks) | E01, E02, E03, E04 | AD-4, AD-5 |
| Rating summary writes from review changes and from cascades | E03, E04 | AD-6, AD-7 |
| Cascade deletes (movie → reviews, user → reviews) | E02, E03, E04 | AD-7 |
| Paged lists (`{ data, meta }`; pair contract 5.6) | E02, E03, E04 | AD-8 |
| Duplicate detection returning 409 (movie title+year, review per user; pair contract 5.6) | E02, E03 | AD-3, ERD indexes |
| Admin cannot demote or delete self | E04 | Single epic; left to E04 |

## Design paradigm and boundaries

**Paradigm: layered monolith in the lecture layout.** One Express process. The code is split by layer (`routes`, `controllers`, `models`, with `middleware`, `services` and `common` beside them), and each resource has one file in each layer. `lectures.md` wins over earlier text here (story 1.5, pair contract 4.0).

| Layer | Responsibility | May import | Must not import |
|---|---|---|---|
| Routes (`src/routes`) | Write one `router.<verb>(path, [authenticate,] [validate(...),] controller.method.bind(controller))` line per route and a `registerDoc` call beside it | Controllers, middleware, schemas, `common`, contracts | Services, models, config |
| Controllers (`src/controllers`) | Extend `BaseController`; read validated input, apply the resource's rules, send status and DTO | Models, services, middleware (ownership checks), `common`, contracts | Routes |
| Services (`src/services`) | Shared logic: rating totals and the review cascade, tokens, user lookup and creation | Models, `common`, contracts | Express, routes, controllers |
| Models (`src/models`) | Mongoose schema, indexes | Mongoose, contracts | Everything else |

Entity ownership: `User` and `Review` belong to Half A, `Movie` and its RatingSummary fields to Half B. Only the review code changes RatingSummary, through the `MovieRatings` port (AD-6). Half B's controllers reach reviews only through the `ReviewCascade` port.

Auth backbone: `authenticate` middleware (AD-4) and `authorize(role)` middleware; ownership checks live in controllers (AD-5).

Telemetry hooks for OKRs: CI publishes test results and coverage (OKR-2, OKR-4); the docs-parity test (OKR-3); the rating consistency check (OKR-6). Runtime logging is request logs in development only.

```mermaid
flowchart TD
  R[routes + registerDoc] --> C[controller extends BaseController]
  R --> MW[middleware<br/>authenticate, authorize, validate]
  C --> M[(Mongoose model)]
  C --> S[service<br/>rating totals, cascade, tokens]
  S --> M
  R --> OA[common/openapi_registry]
  EH[errorHandler] -.->|sendError shape| C
```

## Invariants and decisions

### AD-1 — Routes, controllers and models in the lecture layout

- **Binds:** all
- **Prevents:** business logic in route handlers; Mongoose calls from controllers; untestable services.
- **Rule:** Each resource shall follow routes → controller → model, in `src/routes/`, `src/controllers/` and `src/models/`. A controller shall extend or use the generic `BaseController` (`src/controllers/base_controller.ts`), which holds the Mongoose model. Shared logic that a controller cannot hold cleanly (rating totals, the review cascade, token helpers, user lookup) shall live in `src/services/`. There is no repository layer.
- **Why:** Matches the brief's separation-of-concerns requirement and the server architecture the lectures teach (app, routes, controllers, models; a generic controller).
- **Update (story 1.5, pair contract 4.0):** This replaces the earlier rule of feature modules with routes → controller → service → repository → model and injected repositories. `lectures.md` wins over the earlier text.

### AD-2 — zod schemas as the single source

- **Binds:** all
- **Prevents:** validation, TypeScript types and Swagger disagreeing.
- **Rule:** Each request body, query and path parameter shall have one zod schema. TypeScript types shall come from `z.infer`. OpenAPI shall come from the same schema through `@asteasolutions/zod-to-openapi`.
- **Why:** Clears docs parity (INV-11) and validate first (INV-9) with one artifact.

### AD-3 — One error body, `sendError`, and a last-resort handler

- **Binds:** all
- **Prevents:** stack traces in responses; inconsistent status codes; Mongo errors leaking.
- **Rule:** Code shall throw `AppError` subclasses: `ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409. The `errorHandler` middleware shall map them to the ErrorResponse shape. It shall map a Mongo duplicate key error (code 11000) to 409 and any other error to 500 with the message `Something went wrong. Try again.`
- **Update (story 1.11, pair contract 5.0):** This replaces the rule above. The `AppError` classes are gone. Every handler catches its own errors and answers with `sendError(res, message, status = 400)`, which sends `{ status: 'fail', message }` (lecture 02 A s21). Since pair contract 5.6 a caught error goes through `sendCaughtError`, which picks 400, 401, 409, 500 or 503. A duplicate (email, review, movie) is a 400, not a 409. The last-resort `errorHandler` answers the same shape for what no handler catches: 400 for a bad JSON body or a plain `Error`, 500 for anything else (`Something went wrong. Try again.`). `authenticate` is the one place with another body: 401 `Unauthorized` (plain text) and 403 with the jwt error text.
- **Why:** Express 5 forwards rejected promises to the error handler, so no async wrapper is needed.

### AD-4 — Stateless JWT with live user check

- **Binds:** all
- **Prevents:** deleted or demoted users keeping access until token expiry; divergent token formats.
- **Rule:** The auth service shall sign HS256 access tokens with payload `{ sub, role }`, secret `TOKEN_SECRET` and expiry `TOKEN_EXPIRATION` (default `15m`). The `authenticate` middleware shall accept `Authorization: JWT <token>` or `Bearer <token>`, verify the token, load the User by `sub`, and set `req.user = { id, role }` from the database record. IF the User no longer exists, THEN `authenticate` shall respond 401.
- **Why:** One indexed lookup per write request is cheap at this scale and makes role changes take effect at once.
- **Update (story 1.6, pair contract 4.1):** The access token is short-lived (was `JWT_EXPIRES_IN`, `1d`). Login also returns a refresh token: HS256, payload `{ sub, jti }`, secret `REFRESH_TOKEN_SECRET`, expiry `REFRESH_TOKEN_EXPIRATION` (default `7d`), stored in the User's `refresh_tokens` array (`select: false`). `POST /auth/refresh` swaps the posted token for a pre-signed new one in one atomic `findOneAndUpdate` and returns a new pair; a validly signed token that is not stored (on refresh or logout) clears the user's array and answers 401; `POST /auth/logout` removes one token. The array drops expired tokens and keeps the newest 10. Lecture 02 A defines the method.

- **Update (story 1.11, pair contract 5.0):** The access token carries `{ _id }`; `authenticate` reads it from `Authorization: JWT <token>` (no token: `res.sendStatus(401)`; a bad token, or a user that no longer exists: 403) and sets `req.user = { _id, role }`. Refresh tokens carry `{ _id, jti }` and travel in the same header to `POST /auth/refreshToken` and `POST /auth/logout`, which follow the lecture steps (`findById`, `includes`, `indexOf` and `splice`, `save()`) on a User schema with `optimisticConcurrency`, so a refresh token still works once when two requests race. Failures: refresh 400, logout 403.

- **Update (2026-12-23, pair contract 5.2):** Clients send `Authorization: Bearer <token>` (RFC 6750), for both tokens, and Swagger documents it as `http` bearer. Since pair contract 5.5 any other prefix, `JWT` included, or none, is a 401.
- **Update (2026-12-23, pair contract 5.6):** Every token failure is a JSON 401 with `WWW-Authenticate`, on refresh and logout too; 403 means only that the caller is not allowed. The path is `POST /auth/refresh-token`.
- **Update (2026-12-23, pair contract 5.7):** Refresh and logout take the refresh token from the JSON body, `{ refreshToken }`, not from the header. A missing or non-text field is a 400. Swagger has only `bearerAuth`.

### AD-5 — Ownership checks in controllers

- **Binds:** E02, E03, E04
- **Prevents:** permission rules scattered across routes; inconsistent 403 versus 404 order.
- **Rule:** A controller shall load the resource first and respond 404 when it is missing. Then the controller shall call `assertOwnerOrAdmin(actor, ownerId)`, which throws `ForbiddenError`.
- **Why:** 404 before 403 keeps behavior predictable for API tests. Hiding existence is not needed because reads are public (INV-1).

### AD-6 — Rating summary stored and updated atomically

- **Binds:** E02, E03, E04
- **Prevents:** recomputing averages from all reviews on every read; float drift; two code paths updating ratings differently.
- **Rule:** Movie shall store `ratingCount`, `ratingSum` and `averageRating`. Only `ReviewService` shall change these fields, through the `MovieRatings` port (`applyRatingDelta(movieId, countDelta, sumDelta)`), which the movies module implements. That method shall run one pipeline `updateOne` that sets all three fields together. Responses shall show the RatingSummary as `rating: { average, count }`. The mapper shall round `average` to one decimal. IF `ratingCount` is 0, THEN the mapper shall return `average: null`.
- **Why:** A single-document pipeline update is atomic in MongoDB without transactions. Storing `averageRating` allows an index for sort by rating.

### AD-7 — Cascades in services, no transactions

- **Binds:** E03, E04
- **Prevents:** orphan reviews; stale ratings after user deletion; dependence on replica-set transactions.
- **Rule:** `MovieService.delete` shall call `ReviewCascade.removeAllByMovie`, then delete the movie. The admin user-delete flow shall call `ReviewCascade.removeAllByUser`, which `ReviewService` implements, then delete the user. Only `ReviewService` applies the rating deltas (AD-6). `ReviewService` shall expose `recalculateRating(movieId)` for repair and tests.
- **Why:** Standalone MongoDB and the default in-memory server do not support transactions. Ordered steps plus a repair method keep INV-5 testable.

### AD-8 — List envelope and pagination

- **Binds:** E02, E03, E04
- **Prevents:** each list endpoint inventing its own shape.
- **Rule:** Every list endpoint shall return `{ data: [...], meta: { page, limit, total, totalPages } }`. `page` shall default to 1. `limit` shall default to 20 with a maximum of 100. Single resources shall return the bare object.
- **Update (story 1.11, pair contract 5.0):** This replaces the rule above. A list is a plain JSON array of the stored documents with no paging, filtered by query parameters (`GET /reviews?movie=<id>&user=<id>`); a single resource is the stored document too (`_id`, `__v`).
- **Update (2026-12-23, pair contract 5.6):** The lists of movies, reviews and users are paged again: `{ data, meta: { page, limit, total, totalPages } }` with `?page=` and `?limit=`. The items are still the stored documents.

### AD-9 — Test architecture

- **Binds:** all
- **Prevents:** tests needing a running MongoDB; shared state between tests; one test style for all layers.
- **Rule:** Tests shall use Jest with `ts-jest` and supertest, in `src/tests/**/*.test.ts`, run in band. `src/tests/unit` shall test pure logic and controllers with their collaborators replaced. `src/tests/integration` shall test controllers, services and models against the local MongoDB at `MONGO_URI`. The API tests (flat `src/tests/<resource>.test.ts` files) shall call the app by awaiting `appPromise` (the promise `src/app.ts` exports) through supertest, against the same database, with the member registered in `beforeAll` and logged in in `beforeEach`. The root `jest.setup.ts` shall load `.env.test` (database `movie-reviews-test`) before each test file, and each test file shall empty the collections it uses in its own `beforeAll`; there are no shared test helpers.
- **Why:** The lectures teach Jest with ts-jest and supertest, `--runInBand`, coverage in `coverage/lcov-report`, and cleaning the database before and after tests.
- **Update (story 1.5, pair contract 4.0):** This replaces the earlier Vitest rule. `lectures.md` wins over the earlier text.

### AD-10 — Config validated at startup

- **Binds:** all
- **Prevents:** missing secrets discovered at runtime; secrets in code.
- **Rule:** `src/config/env.ts` shall parse `process.env` with a zod schema once. IF a required variable is missing or invalid, THEN the process shall exit with a message naming the variable. Code shall read config only from this module.

### AD-11 — Every route line has an OpenAPI registration beside it

- **Binds:** all
- **Prevents:** undocumented routes (INV-11); docs drifting from validation.
- **Rule:** Each route file shall write every route as a direct `router.<verb>(path, [authenticate,] [validate(...),] [authorize(...),] controller.method.bind(controller))` line, as in the lectures, and shall call `registerDoc({ method, path, summary, tags, auth, request, responses })` beside it, which registers the OpenAPI operation only. An API test shall fail when the Express route table and the OpenAPI paths differ, and a unit test shall fail when an operation's bearer security and the route line's `authenticate` differ.

### AD-12 — bcrypt for password hashes

- **Binds:** E01, E04
- **Prevents:** a hashing library that differs from the one the lectures teach.
- **Rule:** The users code shall hash passwords with the `bcrypt` package (6.0.0, native, with prebuilt binaries for Node 22 on Linux, macOS and Windows). Cost shall come from `BCRYPT_ROUNDS` (default 10; tests use 4). The User model shall mark `password` and `refresh_tokens` with `select: false`, and user DTO mappers shall never copy them.
- **Update (story 1.6):** This replaces `bcryptjs`, which was chosen to avoid native builds; the lecture uses `bcrypt` and `lectures.md` wins.

### AD-13 — Title search by escaped regex

- **Binds:** E02
- **Prevents:** a text index that misses partial words; regex injection.
- **Rule:** The `q` parameter shall match `title` as a case-insensitive substring after regex escaping. The `director` and `actor` filters shall use the same rule on their fields.
- **Why:** Settles PRD OQ-3. Partial matches suit a small catalog. A text index is the upgrade path if the catalog grows.

### AD-14 — TypeScript 6.0 with CommonJS output

- **Binds:** all
- **Prevents:** lint tooling breaking on an unsupported compiler; mixed module systems.
- **Rule:** The project shall pin `typescript` 6.0.x. The package shall be CommonJS (no `"type": "module"`), with `module` and `moduleResolution` set to `node16`, `esModuleInterop` and `strict` on, `outDir` `dist` and source maps. Relative imports shall have no extension. `npm start` shall compile to `dist/` and run `dist/server.js`; `npm run devstart` shall run `src/server.ts` through nodemon and ts-node.
- **Why:** TypeScript 7.0 is current, but `typescript-eslint` 8.76 supports only TypeScript below 6.1. The lectures teach a CommonJS `tsconfig.json` with `outDir: dist` and a nodemon plus ts-node dev server.
- **Update (story 1.5, pair contract 4.0):** This replaces the earlier ESM rule. `lectures.md` wins over the earlier text.

### AD-15 — Pair split along module ownership

- **Binds:** all
- **Prevents:** both partners editing the same file; one half blocking the other; integration surprises.
- **Rule:** Half A shall own the platform skeleton, auth, users, reviews, Swagger UI serving (`src/docs/`, pair contract 3.4) and README. Half B shall own movies, admin routes, seed and CI. The halves shall meet only through the contract files and ports in the [pair contract](../pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md).
- **Why:** The assignment is a pair assignment; each partner needs half the work with no Git conflicts.

## Consistency conventions

| Concern | Convention |
|---|---|
| Files | `snake_case`, suffixed by layer, in the folder of the layer: `routes/movie_route.ts`, `controllers/movie_controller.ts`, `models/movie_model.ts`, `schemas/movie_schemas.ts`, `services/movie_service.ts` (lectures win over the earlier `kebab-case` rule) |
| Types and classes | `PascalCase`; DTO types end in `Dto` |
| JSON fields | `camelCase`; ids as `id` (string), never `_id` or `__v` |
| Dates | ISO 8601 UTC strings (`createdAt`, `updatedAt` from Mongoose timestamps) |
| IDs in paths | Validated as 24-hex ObjectId by zod; invalid id gives 400 |
| Error body | `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [{ "path": "title", "message": "..." }] } }`; codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_ERROR` |
| Status codes | 200 read/update, 201 create (with body), 204 delete (no body) |
| Validated input | `validate` writes the parsed values back onto `req.body`, `req.params` and `req.query` (`req.query` through `Object.defineProperty`, because Express 5 makes it a read-only getter); handlers read them there, and there is no `req.validated` |
| Updates | `PATCH` with a partial body (pair contract 5.6); at least one field required; `PUT` only for the whole role |
| Strings | Trimmed by zod; empty after trim is invalid where required |
| Logging | `morgan('dev')` outside tests; no logging of passwords or tokens |
| Config | Only via `config` from `src/config/env.ts`; `.env.example` lists every key |
| Mongoose hooks | `async` functions only; no `next` callbacks |
| Commits | Conventional commits (`feat:`, `test:`, `fix:`, `chore:`, `docs:`); test commit before or with its implementation |

## Stack

Versions checked on the npm registry on 2026-12-17.

| Name | Version |
|---|---|
| Node.js | 22 LTS (engines `>=22.12`) |
| TypeScript | 6.0.3 (AD-14) |
| Express | 5.3.0 |
| Mongoose | 9.13.6 |
| zod | 4.6.7 |
| @asteasolutions/zod-to-openapi | 9.3.0 |
| swagger-ui-express | 5.0.1 |
| jsonwebtoken | 9.0.3 |
| bcrypt / @types/bcrypt | 6.0.0 / 6.0.0 |
| helmet / cors / morgan | 9.0.0 / 2.8.6 / 1.12.1 |
| Jest + ts-jest + @types/jest | 30.5.2 + 29.4.15 + 30.0.0 |
| supertest | 7.3.2 |
| nodemon + ts-node (dev runner) | 3.1.14 + 10.9.2 |
| ESLint + typescript-eslint | 10.17.0 + 8.76.0 |
| Prettier | 3.10.3 |
| dotenv | 18.0.10 |

## Structural seed and operations

**Environments:** local development (`npm run devstart`, nodemon with ts-node, against a local or Docker MongoDB), test (the local MongoDB at `MONGO_URI` from `.env.test`), CI (GitHub Actions, Node 22, starts a MongoDB service). No production deployment is in scope.

**Operations envelope:** no metered dependencies, so no spend caps. Pre-ship gate per PR: `npm run lint`, `npm run typecheck`, `npm test` all pass in CI. Backups and scaling are out of scope.

**Scripts:** `devstart`, `build`, `start`, `lint`, `format`, `typecheck`, `test`, `test:coverage`, `seed`.

**Directory scaffold:**

```text
src/
  app.ts                 exports the promise (appPromise): connects MongoDB, resolves with the Express app
  server.ts              awaits appPromise, listens
  routes/                index.ts, auth_, user_, review_, health_, docs_, movie_route.ts (one router per resource)
  controllers/           base_controller.ts, auth_, user_, review_, health_, movie_controller.ts
  models/                user_model.ts, review_model.ts, movie_model.ts (default exports User, Review, Movie)
  schemas/               request schemas per resource
  services/              token, user, review (rating totals and cascade), register_ports
  common/                the middleware (auth_middleware.ts, validate.ts, error_handler.ts, not_found.ts), errors, registerDoc (OpenAPI registration), OpenAPI registry, paging, object id, messages
  contracts/             pair contract: dto, schemas, ports, registry
  docs/                  OpenAPI document builder, parity and example checks, theme
  tests/                 auth, review, user, docs, app, health .test.ts; unit/ integration/
scripts/seed.ts
```

### Data model (ERD)

```mermaid
erDiagram
  USER ||--o{ MOVIE : "createdBy"
  USER ||--o{ REVIEW : "user"
  MOVIE ||--o{ REVIEW : "movie"

  USER {
    ObjectId _id PK
    string email UK "lowercase, trimmed"
    string name "1-60 chars"
    string password "bcrypt hash, select false"
    string role "user | admin"
    date createdAt
    date updatedAt
  }
  MOVIE {
    ObjectId _id PK
    string title "1-200 chars"
    int releaseYear "1888 to current year + 5"
    string[] genres "1-5 values from Genre list"
    string director "1-100 chars"
    string[] actors "0-50 names, each 1-100 chars"
    string description "0-2000 chars"
    ObjectId createdBy FK "User"
    int ratingCount "default 0"
    int ratingSum "default 0"
    double averageRating "null when ratingCount is 0"
    date createdAt
    date updatedAt
  }
  REVIEW {
    ObjectId _id PK
    ObjectId movie FK "Movie"
    ObjectId user FK "User"
    int rating "1-5"
    string text "1-2000 chars"
    date createdAt
    date updatedAt
  }
```

| Collection | Index | Purpose |
|---|---|---|
| users | `{ email: 1 }` unique | Login lookup; 409 on duplicate registration |
| movies | `{ title: 1, releaseYear: 1 }` unique, collation strength 2 | Case-insensitive duplicate movie gives 409 |
| movies | `{ genres: 1 }`, `{ releaseYear: 1 }`, `{ averageRating: -1 }`, `{ createdAt: -1 }` | Filters and sorts |
| reviews | `{ movie: 1, user: 1 }` unique | One review per movie (INV-4) |
| reviews | `{ movie: 1, createdAt: -1 }`, `{ user: 1 }` | Movie review list; cascades and "my reviews" |

`createdBy` on Movie is kept when its creator is deleted (the movie stays in the catalog; only admins can then edit it). The Genre list is defined in code (`src/modules/movies/genres.ts`) and settled in E02.

## Contract index

| Contract | Status | Owning epic | Canonical path |
|---|---|---|---|
| OpenAPI document | Generated at runtime | E01 (registry), all epics (paths) | `GET /api-docs.json`, built in `src/docs/` from the registry in `src/common/openapi/` |
| ErrorResponse schema (`{ status: 'fail', message }`) | Fixed by AD-3 | E01 | `src/contracts/schemas.ts` |
| AccessToken claims | Fixed by AD-4 | E01 | `src/modules/auth/auth.service.ts` |

API surface (story 1.11: no `/api/v1` prefix; auth: P public, A authenticated, O owner or admin, AD admin, R refresh token in the body):

| Method and path | Auth | Epic |
|---|---|---|
| `GET /`, `GET /health` | P | E01 |
| `POST /auth/register`, `POST /auth/login` | P | E01 |
| `POST /auth/refresh-token`, `POST /auth/logout` | R | E01 |
| `GET /users/me` | A | E01 |
| `GET /movies`, `GET /movies/:id` | P | E02 |
| `POST /movies` | A | E02 |
| `PATCH /movies/:id`, `DELETE /movies/:id` | O | E02 |
| `GET /reviews` (`?movie=`, `?user=`), `GET /reviews/:id` | P | E03 |
| `POST /reviews` | A | E03 |
| `PATCH /reviews/:id` (author only), `DELETE /reviews/:id` | O | E03 |
| `GET /users`, `PUT /users/:id/role`, `DELETE /users/:id` | AD | E04 |
| `GET /api-docs`, `GET /api-docs.json` | P | E01 |

## Capability map

| Epic / capability | Module location | Governing decisions |
|---|---|---|
| E01 / CAP-1, CAP-7 | `src/common/*`, `src/config`, `src/modules/auth`, `src/modules/users` (me) | AD-1–AD-4, AD-9–AD-12, AD-14 |
| E02 / CAP-2, CAP-3 | `src/modules/movies` | AD-1, AD-5, AD-8, AD-13 |
| E03 / CAP-4, CAP-5 | `src/modules/reviews`, `MovieRepository.applyRatingDelta` | AD-5–AD-8 |
| E04 / CAP-6, CAP-5, CAP-7 | `src/modules/users` (admin), `scripts/seed.ts`, `.github/workflows/ci.yml`, `README.md` | AD-4, AD-5, AD-7, AD-9 |

## Explicitly deferred decisions

| Deferred | Owner | Revisit when |
|---|---|---|
| Exact Genre list | E02 | E02 story refinement |
| Tie-breakers for movie list sorts (sort keys are fixed in EXPERIENCE.md) | E02 | E02 story refinement |
| Whether `GET /movies/:id` embeds latest reviews | E03 | E03 story refinement |
| Rate limiting and login lockout | Future | If deployed publicly |
| Docker Compose file for local MongoDB | E04 | If time allows |

## Open questions

- Which GitHub repository hosts the code (PRD OQ-2) — Amit, before the first PR.

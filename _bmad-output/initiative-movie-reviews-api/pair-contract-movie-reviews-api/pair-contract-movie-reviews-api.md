---
title: "Movie Reviews REST API — 50/50 Pair Split and Interface Contract"
template: arch-spine-companion
status: final
version: 4.4
created: 2026-12-17
updated: 2026-12-17
sources:
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
---

# 50/50 Pair Split and Interface Contract

This document splits the Movie Reviews API into two halves that two people build in parallel without editing the same files. It is a companion to the [architecture spine](../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md) (AD-15). Both partners agree to it before any code is written. A change to anything in section 3 needs both partners' OK. The course lectures win over this document where they disagree (`_bmad-output/initiative-movie-reviews-api/lectures.md`).

Version 4.4 (2026-12-17): story 1.10 (route files and Swagger registration; Batch 3 of `lectures-checklist.md`). No HTTP change. Route files are named `<resource>_route.ts` (`auth_route.ts`, `user_route.ts`, `review_route.ts`, `health_route.ts`, `docs_route.ts`; Half B's `movie_route.ts`, was `movies_routes.ts`) and each is `const router = express.Router()` ending in `export = router`; `src/app.ts` imports them as `authRoute`, `userRoute`, `reviewRoute`, `movieRoute`, `healthRoute` and `docsRoute`. `admin_routes.ts` is gone: Half B adds its three admin user lines at the end of `user_route.ts` (one router per resource), through a PR Half A approves, as for `app.ts`; their handlers go into `user_controller.ts`. `defineRoute` is gone. A route is one direct line, `router.<verb>(path, [authenticate,] [validate({ params, query, body }),] [authorize('admin'),] controller.method.bind(controller))`, and `registerDoc({ method, path, summary, tags, auth, request, responses })` beside it registers only the OpenAPI operation (OpenAPI-style `{id}` path, `auth` only says whether the operation carries bearer security). `src/common/index.ts` exports `registerDoc` and `validate`. A new unit test (`route-files.test.ts`) fails when a route line has no operation, an operation has no route line, bearer security and `authenticate` disagree, `auth: 'admin'` and `authorize('admin')` disagree, or a `validate(...)` schema is not the object registered with `registerDoc` (section 3.4 lists exactly what it checks). `src/routes/index.ts` (`GET /`) exists but is not mounted until the HTTP batch.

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
| Routes to implement | `GET /health`, `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /users/me`, `GET /movies/{movieId}/reviews`, `POST /movies/{movieId}/reviews`, `GET /reviews/{id}`, `PUT /reviews/{id}`, `DELETE /reviews/{id}`, `GET /users/me/reviews`, `GET /api-docs`, `GET /api-docs.json` (**14**) | `GET /movies`, `POST /movies`, `GET /movies/{id}`, `PUT /movies/{id}`, `DELETE /movies/{id}`, `GET /users`, `PUT /users/{id}/role`, `DELETE /users/{id}` (**8**) |
| Collections | `users` (model and auth), `reviews` | `movies` |
| Files owned | Everything not listed for Half B: `src/app.ts`, `src/server.ts`, `src/common/` (including the middleware), `src/contracts/`, `src/models/` (including `movie_model.ts`), `src/services/` (including `register_ports.ts`), `src/schemas/` (`auth_schemas.ts`, `review_schemas.ts`), `src/controllers/` (`base_controller.ts`, `auth_controller.ts`, `user_controller.ts`, `review_controller.ts`, `health_controller.ts`), `src/routes/` (`auth_route.ts`, `user_route.ts`, `review_route.ts`, `health_route.ts`, `docs_route.ts`, `index.ts`), `src/docs/`, `README.md`, `jest.config.ts` and the other root config files | `src/routes/movie_route.ts`, the three admin route lines at the end of `src/routes/user_route.ts` (added through a PR Half A approves), `src/controllers/movie_controller.ts`, and the files these need that Half B adds: `src/schemas/movie_schemas.ts`, `src/schemas/admin_schemas.ts`, `src/services/movie_service.ts`, `src/services/register_half_b_ports.ts`; `scripts/`, `.github/`, `docs/catalog-admin.md` |
| Tests owned | `src/tests/**/auth*`, `src/tests/**/users*`, `src/tests/**/reviews*`, `src/tests/**/ratings*`, `src/tests/**/docs*`, `src/tests/**/base-controller*`, `src/tests/helpers/` | `src/tests/**/movies*`, `src/tests/**/admin*`, `src/tests/**/seed*` |
| Hard parts | Skeleton and contract PR, JWT, error handling, one-review rule, atomic rating updates, OpenAPI serving and the docs-parity test | Search, filters, sort and paging; admin cascades; CI with coverage gate |

Why this cut: each file has one owner, so no file is edited by both. The halves meet only through the contract files and two ports (section 3). Half A implements 14 routes and Half B 8 (version 3.4 moved the two docs routes to Half A at Amit's request; version 4.1 added refresh and logout).

**Who does Swagger?** Both, in two layers:

- **Every route's documentation** is written by whoever owns the route. `registerDoc` (added by story 1.10, not by the contract PR) registers the OpenAPI operation, with schemas and examples, beside the route line. `route-files.test.ts` fails when (a) a route line has no operation or an operation has no route line, (b) the operation carries bearer security but the line has no `authenticate`, or the reverse, (c) the doc says `auth: 'admin'` but the line has no `authorize('admin')`, or the reverse, or (d) a schema object passed to `validate(...)` is not the same object given to `registerDoc` for that route. It does not compare summaries, descriptions, tags, responses or examples; the docs-parity and examples tests cover paths, methods and example presence.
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

Base path `/api/v1`. Shapes, status codes, error codes and messages follow [EXPERIENCE.md](../ux-system-movie-reviews-api/EXPERIENCE.md) (Component Patterns, State Patterns) and the architecture spine conventions:

- Errors: `{ "error": { "code", "message", "details?" } }`; `VALIDATION_ERROR` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_ERROR` 500.
- Lists: `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`; page default 1, limit default 20, max 100.
- Ids: 24-hex strings named `id`. Dates: ISO 8601 UTC. Status: 200 read/update, 201 create, 204 delete.
- Check order: route → token → input → resource exists → permission → conflict. A route line lists `authenticate`, then `validate(...)`, then `authorize('admin')`, then the handler, in that order, so a caller with a valid token and a malformed id gets 400 before 403. A malformed id answers `VALIDATION_ERROR` with the message "id must be a valid id." (EXPERIENCE.md State Patterns).
- Mongoose errors: the error handler maps a Mongoose `ValidationError` or `CastError` to 400 `VALIDATION_ERROR` with one `details` entry per field, so `BaseController.post` and `update` never answer 500 for bad data.
- Authorization header: `Authorization: JWT <token>` or `Authorization: Bearer <token>` (section 3.7). Swagger keeps the single security scheme `bearerAuth` and says that `JWT <token>` also works.

### 3.2 Shared types — `src/contracts/dto.ts`

```ts
export type Role = 'user' | 'admin';

export const GENRES = [
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family',
  'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western',
] as const;
export type Genre = (typeof GENRES)[number];

export interface PublicUser { id: string; name: string }
export interface UserDto { id: string; name: string; email: string; role: Role; createdAt: string }
export interface TokenPair { accessToken: string; refreshToken: string; expiresIn: string } // expiresIn: the access token's lifetime, e.g. '15m'
export interface AuthResult extends TokenPair { user: UserDto } // login only; register returns UserDto

export interface RatingSummary { average: number | null; count: number } // average rounded to 1 decimal

export interface MovieDto {
  id: string; title: string; releaseYear: number; genres: Genre[]; director: string;
  actors: string[]; description: string; rating: RatingSummary;
  createdBy: PublicUser | null; // null when the creator account was deleted
  createdAt: string; updatedAt: string;
}

export interface ReviewDto {
  id: string; movieId: string; user: PublicUser; rating: number; text: string;
  createdAt: string; updatedAt: string;
}

export interface Page<T> { data: T[]; meta: { page: number; limit: number; total: number; totalPages: number } }

export type ErrorCode = 'VALIDATION_ERROR' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL_ERROR';
export interface ErrorBody { error: { code: ErrorCode; message: string; details?: { path: string; message: string }[] } }
```

Matching zod schemas for OpenAPI (`ErrorResponse`, `Page`, `PublicUser`, `UserDto`, `RatingSummary`, `MovieDto`, `ReviewDto`) are in `src/contracts/schemas.ts`.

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
| `authenticate` (`src/common/auth_middleware.ts`, default export) | Express middleware | Verifies the access token from `Authorization: JWT <token>` or `Bearer <token>`, loads the User, sets `req.user: AuthUser`; any other scheme, a refresh token or a bad token is 401 |
| `authorize(...roles: Role[])` (`src/common/auth_middleware.ts`) | middleware factory | 403 when `req.user.role` is not listed |
| `AuthUser` | `{ id: string; role: Role }` | Type of `req.user`; role read from the database on each request |
| `assertOwnerOrAdmin(actor, ownerId, message)` (`src/common/auth_middleware.ts`) | function | Throws `ForbiddenError(message)` unless owner or admin |
| `registerDoc({ method, path, summary, tags, auth, request, responses })` (`src/common/register_doc.ts`) | function | Registers the OpenAPI operation into `openApiRegistry`; it takes no router and no handler (the route line is written in the route file); `method`: `'get' \| 'post' \| 'put' \| 'delete'`; `auth`: `'public' \| 'user' \| 'admin'` adds bearer security and the 401 (and 403) responses; every response with a body needs an example |
| `validate({ params?, query?, body? })` (`src/common/validate.ts`) | middleware factory | Parses the three parts with zod, replaces them on the request, answers 400 `VALIDATION_ERROR` otherwise; goes between `authenticate` and `authorize` on a route line |
| `openApiRegistry` (`src/common/openapi_registry.ts`) | zod-to-openapi registry | Half A builds the document from it in `src/docs/`; it includes every operation registered when the document is requested |
| `req.body`, `req.params`, `req.query` | parsed by zod | `validate` replaces them with the parsed values (a query is replaced with `Object.defineProperty`, because Express 5 makes it a getter), so a handler reads them directly. There is no `req.validated` |
| `AppError(status, code, message, details?)` | class | Base of every deliberate error; `status: number`, `code: ErrorCode`, `details?: { path, message }[]`. Mapped by the central error handler |
| `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError` | `(message, details?)` | Subclasses of `AppError` with the status and code fixed. `message` is optional only for `ValidationError` (default "Request is invalid.") and `UnauthorizedError` (default "Log in to do this."); the other three require it |
| `parsePaging(query)`, `toPage(items, total, page, limit)` | helpers | Page envelope |
| `PageSchema(item, name)` (`src/contracts/schemas.ts`) | zod schema factory, not a schema | Call it once per list with the item schema and a unique OpenAPI name, e.g. `PageSchema(MovieDtoSchema, 'MoviePage')` |
| Env values | `process.env.<NAME>` (no module) | `src/app.ts` calls `dotenv.config()` first; every file reads `process.env` where it uses a value. Names: `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `PORT`, `TOKEN_EXPIRATION`, `REFRESH_TOKEN_EXPIRATION`; `ADMIN_EMAIL`, `ADMIN_PASSWORD` (used by seed). Read a token expiry at the moment you sign |
| `BaseController<T>` (`src/controllers/base_controller.ts`) | generic class, `constructor(model: Model<T>)`; the 404 text is the overridable field `notFoundMessage`; the file also default-exports `createController(Model)` | Holds the Mongoose model and gives it the handlers `getAll`, `getById`, `post`, `update` and `del`, plus the overridable `toDto`, `listFilter` and `listSort`. Half B's movie controller and the admin handlers (in `user_controller.ts`) extend it and override what differs; handlers are `(req: Request, res: Response)` and handlers use `this`, so bind them when passing them to a route (`controller.getById.bind(controller)`) |
| the app promise (`src/app.ts`, `export =`) | `Promise<Express>`, imported as `appPromise` | Connects MongoDB, registers Half A's ports, builds the app and resolves with it; `server.ts` and the tests await it. There is no `initApp()` or `createApp()` |
| `UserAdmin` / `userAdmin` (`src/services/user_service.ts`) | `list(paging): Promise<Page<UserDto>>`, `setRole(id, role): Promise<UserDto>`, `remove(id): Promise<void>`, `exists(id): Promise<boolean>`, `createUser({ name, email, password, role })`: `Promise<UserDto>` | Data access for Half B's admin routes and seed; `createUser` hashes the password with the `bcrypt` package; `remove` deletes only the user document |

Mounting is fixed in `src/app.ts` by the contract PR: `authRoute`, `userRoute`, `reviewRoute` (Half A) and `movieRoute` (`src/routes/movie_route.ts`, Half B) at `/api/v1`; `docsRoute` (`src/routes/docs_route.ts`, Half A since version 3.4) at the root. `healthRoute` is mounted both at the root and at `/api/v1`, so `GET /health` and `GET /api/v1/health` both answer; it is registered once in OpenAPI as the single path `/health` (server URL `/api/v1`). The docs-parity test allows this: one documented path for two Express mounts. Each route file creates `const router = express.Router()` and ends with `export = router`. Half B's `movie_route.ts` starts as an empty router. After the contract PR, `src/app.ts` changes only through a PR both partners approve (section 6), as for the `registerHalfAPorts()` call and the later `registerHalfBPorts()` call (section 3.5). `registerDoc` takes OpenAPI-style paths (`/movies/{id}`) and the route line beside it takes Express paths (`/movies/:id`). `parsePaging` accepts limit 1–100 (default 20) and page ≥ 1 (default 1); other values give 400. `authenticate`, `authorize` and `assertOwnerOrAdmin` work from the contract PR onward; `UserAdmin` arrives with Half A's second story (E01.2).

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

- **Half A registers `ReviewCascade`** with `registerHalfAPorts()` from `src/services/register_ports.ts`. It is idempotent and does not depend on import order. The app promise calls it once MongoDB is connected, before it builds the app. Any entry point that does not build the app, such as the seed script or a service test that wants the real cascade, calls it once before using the port. The app promise (and so the app that `setupTestDb()` waits for and `api()` uses) replaces any ReviewCascade set before it resolved; a test that injects one sets it after `setupTestDb()` has finished and restores `defaultReviewCascade` afterwards.
- **Half B registers `MovieRatings`** with a `registerHalfBPorts()` function (it calls `setMovieRatings`), mirroring `registerHalfAPorts()`. It lives in `src/services/register_half_b_ports.ts`, which Half B owns. The app promise calls it, and so does the seed script, because an import side effect in a module that `app.ts` imports would not run in the seed script. `src/app.ts` is a Half A file, so Half B does not edit it: Half A adds the single call to `registerHalfBPorts()` in the integration PR that both partners approve (section 6, contract files). Until then, the app promise calls only Half A's `registerHalfAPorts()` and the registry returns the default `MovieRatings`.
- **`setRatingTotals` on a missing movie is a no-op.** It must not throw, because Half A's cascades may rebuild a movie's totals after the movie is already gone. Half B's implementation keeps this behavior, and so does the default `MovieRatings` in `src/contracts/registry.ts` (pinned by `src/tests/integration/movie-ratings-stub.test.ts`).
- **Read ports at call time.** Code that uses a port calls `getReviewCascade()` or `getMovieRatings()` inside the function that needs it, every time. It never stores the result in a module-level constant, a default argument or a constructor field that is built at import time: a value captured at load keeps the stub forever, whatever is registered later. Half A's reviews controller and review service follow this rule: they call `getMovieRatings()` on every use.

### 3.6 Test tooling and helpers that Half A provides — `jest.config.ts` and `src/tests/helpers/`

Tests run on Jest with ts-jest and supertest (`npm test` is `tsc && jest --detectOpenHandles --coverage --forceExit --runInBand`; coverage is written to `coverage/lcov-report/index.html`). `jest.config.ts` holds only `preset`, `testEnvironment`, `roots`, `setupFiles`, `testMatch` and `testTimeout`. Test files end in `.test.ts` and live under `src/tests/`. The root `jest.setup.ts` loads `.env.test` (committed, test values only, with secrets made by `openssl rand -hex 64`); its `MONGO_URI` is `mongodb://localhost:27017/movie-reviews-test`, so a MongoDB must run on the machine, and Half B's CI must start one. Every test file shares that database, so the files run one after another (`--runInBand`). Half B's tests use the same helpers.

| Helper | Purpose |
|---|---|
| `setupTestDb()` | Waits for `appPromise` (it connects the local MongoDB at `MONGO_URI`), builds the indexes, and clears all collections before and after each test |
| `createUser({ role? })` → `{ user, token, password }` | Creates a User and signs an access token for 401/403 tests (no refresh token is stored) |
| `loginAs(email, password?)` → `{ accessToken, refreshToken }` | Logs in through the API, so the refresh token is stored |
| `api()` | `supertest` on the app that `setupTestDb()` got from `appPromise` |
| `insertMovie(overrides?)` | Inserts a raw movie document through the contract movie schema |

`src/models/movie_model.ts` holds the Mongoose schema for `Movie` (fields and indexes from the ERD) and registers the model once: `const Movie = mongoose.model<IMovie>('Movie', movieSchema); export default Movie;`. Half B imports `Movie` from `src/models/movie_model.ts` (its `MovieController` extends `BaseController<IMovie>` with it) and never registers a second model. The schema object is not exported; use `Movie.schema` when a test needs it.

**Rule: the Movie schema is not extended after import.** `movie_model.ts` compiles the model when it is imported, and Mongoose reads the schema at that moment, so methods, statics or virtuals added to `Movie.schema` later never reach the model. Half B puts movie behaviour (queries, mapping to `MovieDto`) in its controller and, where shared, in `src/services/movie_service.ts`. Any change to the schema itself (fields, indexes, virtuals, statics) is made in `src/models/movie_model.ts` in a PR both partners approve. `src/tests/integration/movie-schema.test.ts` documents this.

### 3.7 Tokens and the token routes (Half A, story 1.6)

The method is lecture 02 A. Half B reads none of this at run time; it needs `authenticate` and `authorize` only, and it must never select or return `User.refresh_tokens`.

| Route | Request | Success | Failure |
|---|---|---|---|
| `POST /auth/register` | `{ name, email, password }` | 201 `UserDto`, no tokens | 400, 409 |
| `POST /auth/login` | `{ email, password }` | 200 `AuthResult`: `{ user, accessToken, refreshToken, expiresIn }` | 400, 401 |
| `POST /auth/refresh` | `{ refreshToken }` | 200 `TokenPair` | 400, 401 |
| `POST /auth/logout` | `{ refreshToken }` | 204 | 400, 401 |

- **Access token:** HS256, payload `{ sub, role }`, signed with `ACCESS_TOKEN_SECRET`, valid for `TOKEN_EXPIRATION` (15 minutes in `.env.example`). Sent as `Authorization: JWT <token>` or `Authorization: Bearer <token>`; the role is still read from the database on each request.
- **Refresh token:** HS256, payload `{ sub, jti }` with a unique `jti`, signed with `REFRESH_TOKEN_SECRET` (a different secret, so neither kind passes as the other), valid for `REFRESH_TOKEN_EXPIRATION` (7 days in `.env.example`). Each login stores its refresh token in the user's `refresh_tokens` array, one entry per device. Login and refresh drop entries that expired more than 60 seconds ago (best effort: a failed cleanup is logged and never fails the request; the grace keeps a token that was just verified from being pruned by a concurrent cleanup). The array is capped at 10 entries (`MAX_REFRESH_TOKENS`), newest at the end: login uses `$push` with `$each` and `$slice: -10`, and rotation appends the new token at the end, so the cap drops the least recently issued or rotated token. A device that keeps refreshing is not the one dropped. The dropped device's next refresh finds its token missing, takes the reuse path below and signs out all of the user's devices.
- **Rotation:** refresh signs the next refresh token, then replaces the posted one with it in one atomic write (`findOneAndUpdate` matching the posted token, with an update pipeline that filters the posted token out, appends the new one at the end and keeps the last 10), which also returns the user's current role for the new access token; the posted token never works again. Of two simultaneous requests with the same token, only the one whose write matched succeeds; the others take the reuse path, so after such a race the user's stored tokens end empty.
- **Reuse:** IF a validly signed refresh token is not stored (used before, logged out, or never issued), THEN refresh clears every refresh token of that user and answers 401 "Your session has expired. Log in again."
- **Logout:** removes the posted token and answers 204 and leaves the user's other devices signed in; a validly signed token that is not stored (already logged out or rotated, or never issued) is reuse, exactly as in refresh: every refresh token of that user is cleared and the answer is 401 with the same message; a token that is invalid or expired answers 401 and clears nothing. The access token stays valid until it expires.
- **Passwords:** hashed with the `bcrypt` package, `bcrypt.genSalt(10)` then `bcrypt.hash(password, salt)` (INV-7).

## 4. Who builds what

| Story | Half | Needs from the other half |
|---|---|---|
| Contract PR: skeleton, contracts, `registerDoc`, test helpers (part of E01.1) | A | Review and approval |
| E01.1 Visitors register and log in (+ `/health`) | A | — |
| E01.6 Members stay signed in with refresh tokens and can log out (`/auth/refresh`, `/auth/logout`) | A | — |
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
| B | Admin tests before E01.2 | Use `createUser()` tokens from the contract PR | No change needed |

## 6. Rules both partners follow

- Touch only your own files; a change in a file of the other half is a request, not a commit.
- Change a contract file (`src/contracts/*`, `src/models/movie_model.ts`, signatures in 3.4, `src/app.ts`, `jest.config.ts`, `package.json` dependencies) only in a PR both approve.
- Follow the lecture methods (`lectures.md`): extend `BaseController`, bind handlers when passing them to routes, get the app from `appPromise`, and write tests as `*.test.ts` for Jest.
- All dependencies are added in the contract PR; a later dependency goes in its own small PR.
- Conventional commits; tests before or with their implementation (TDD).
- Each half keeps line coverage of its own files at 80% or more.

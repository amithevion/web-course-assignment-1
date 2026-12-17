---
title: "Movie Reviews REST API — 50/50 Pair Split and Interface Contract"
template: arch-spine-companion
status: draft
created: 2026-12-17
updated: 2026-12-17
sources:
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
---

# 50/50 Pair Split and Interface Contract

This document splits the Movie Reviews API into two halves that two people build in parallel without editing the same files. It is a companion to the [architecture spine](../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md) (AD-15). Both partners agree to it before any code is written. A change to anything in the "Contract" sections needs both partners' OK.

## 1. The split at a glance

| | **Half A — Platform, identity and administration** | **Half B — Catalog, reviews and ratings** |
|---|---|---|
| In one line | The service everyone runs on, accounts, permissions, admin tools, and the submission package | Everything about movies and reviews, including the rating math |
| Capabilities (PRD) | CAP-1 Identity and access, CAP-6 User administration, CAP-7 Verifiable delivery | CAP-2 Catalog management, CAP-3 Discovery, CAP-4 Reviews, CAP-5 Rating summary |
| Endpoints | `GET /health`, `POST /auth/register`, `POST /auth/login`, `GET /users/me`, `GET /users`, `PATCH /users/{id}/role`, `DELETE /users/{id}`, `/api-docs`, `/api-docs.json` (9) | `GET/POST /movies`, `GET/PATCH/DELETE /movies/{id}`, `GET/POST /movies/{movieId}/reviews`, `GET/PATCH/DELETE /reviews/{id}`, `GET /users/me/reviews` (11) |
| Collections | `users` | `movies`, `reviews` |
| Folders owned | `src/app.ts`, `src/server.ts`, `src/config/`, `src/db/`, `src/common/`, `src/modules/auth/`, `src/modules/users/`, `scripts/`, `.github/`, `README.md`, root config files | `src/modules/movies/`, `src/modules/reviews/`, `docs/catalog-and-reviews.md` |
| Tests owned | `tests/**/auth*`, `tests/**/users*`, `tests/**/platform*`, `tests/helpers/` | `tests/**/movies*`, `tests/**/reviews*`, `tests/**/ratings*` |
| PRD requirements | 33 (E01: 19, E04: 14) | 35 (E02: 17, E03: 18) |
| Hard parts | Project skeleton, error handling, JWT, docs generation, test harness, CI | Search/filter/sort, one-review rule, atomic rating updates, cascades |

Why this cut: each half owns whole modules and whole collections, so no file is edited by both. The only meeting points are the shared contract files (section 3), which are written once, at the start, by Half A and reviewed by Half B.

**Recommended:** Amit takes Half A. Half A goes first and unblocks the partner, and it carries the submission package (README, CI, seed), which the person submitting should own.

## 2. How the work flows in git

```mermaid
flowchart LR
  C[Contract PR<br/>Half A writes, Half B approves] --> A1[A: Auth and tokens<br/>E01.1, E01.2]
  C --> B1[B: Movies CRUD<br/>E02.1]
  A1 --> A2[A: Admin users<br/>E04.1, ReviewCascade stub]
  A2 --> A3[A: Seed, README, CI<br/>E04.2, CatalogSeeder stub]
  B1 --> B2[B: Search, filter, sort<br/>E02.2]
  B1 --> B3[B: Reviews and ratings<br/>E03.1]
  B3 --> B4[B: Cascades, my reviews,<br/>real ports E03.2]
  A3 --> I[Integration checkpoint<br/>stubs replaced, full suite]
  B2 --> I
  B4 --> I
```

1. **Contract PR first.** Half A opens one PR with the project skeleton and every file in section 3. Half B reviews and approves it. After it merges, neither partner edits those files without the other's OK.
2. **Parallel branches.** Each partner works on `a/<story>` or `b/<story>` branches and touches only their own folders (section 1). PRs need green CI.
3. **Stubs until the other side lands.** Each half codes against the ports in section 3.5, using the stubs in section 5. When the real code merges, the stub stays in tests only.
4. **Integration checkpoint.** When both halves are merged, run the full suite and the README demo script together.

## 3. Contract

### 3.1 API surface and conventions

Base path `/api/v1`. All shapes, status codes, error codes and messages follow [EXPERIENCE.md](../ux-system-movie-reviews-api/EXPERIENCE.md) (Component Patterns and State Patterns) and the architecture spine conventions. Specifically:

- Errors: `{ "error": { "code", "message", "details?" } }`; codes `VALIDATION_ERROR` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_ERROR` 500.
- Lists: `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`; page default 1, limit default 20, max 100.
- Ids: 24-hex strings, field name `id`. Dates: ISO 8601 UTC strings.
- Status: 200 read and update, 201 create, 204 delete.
- Check order: route → token → input → resource exists → permission → conflict.

### 3.2 Shared types — `src/contracts/dto.ts` (written in the contract PR)

```ts
export type Role = 'user' | 'admin';

export const GENRES = [
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family',
  'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western',
] as const;
export type Genre = (typeof GENRES)[number];

export interface PublicUser { id: string; name: string }

export interface UserDto { id: string; name: string; email: string; role: Role; createdAt: string }

export interface AuthResult { user: UserDto; token: string; expiresIn: string }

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

export interface ErrorBody { error: { code: ErrorCode; message: string; details?: { path: string; message: string }[] } }
export type ErrorCode = 'VALIDATION_ERROR' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL_ERROR';
```

The matching zod schemas for the OpenAPI document (`ErrorResponse`, `Page`, `PublicUser`, `UserDto`, `MovieDto`, `ReviewDto`) live in `src/contracts/schemas.ts`, also in the contract PR.

### 3.3 Data model ownership (ERD)

| Mongoose model name | Collection | Owner | Fields the other half may rely on |
|---|---|---|---|
| `User` | `users` | Half A | `_id`, `name`, `role` (Half B may `populate('user', 'name')` / `populate('createdBy', 'name')`; never reads `email` or `passwordHash`) |
| `Movie` | `movies` | Half B | none (Half A never reads movies directly) |
| `Review` | `reviews` | Half B | none (Half A uses the `ReviewCascade` port) |

Field lists, limits and indexes are as in the architecture spine ERD. Half B stores `createdBy` and `user` as `ObjectId` refs to model `User`.

### 3.4 Platform API that Half A provides — `src/common/` (signatures fixed in the contract PR)

| Export | Signature | Behavior |
|---|---|---|
| `authenticate` | Express middleware | Verifies the bearer token, loads the User, sets `req.user: AuthUser`; else 401 |
| `authorize(...roles: Role[])` | Express middleware factory | 403 when `req.user.role` is not listed |
| `AuthUser` | `{ id: string; role: Role }` | Type of `req.user` |
| `assertOwnerOrAdmin(actor: AuthUser, ownerId: string, message: string)` | function | Throws `ForbiddenError(message)` unless owner or admin |
| `defineRoute(router, { method, path, summary, tags, auth, request, responses, handler })` | function | Registers route, validation, auth and the OpenAPI operation; `auth`: `'public' \| 'user' \| 'admin'` |
| `req.validated.{body,query,params}` | typed by the zod schemas | Parsed input; never read raw `req.query` |
| `AppError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError` | classes `(message, details?)` | Mapped by the central error handler |
| `paginate(query)` / `toPage(items, total, page, limit)` | helpers | Page envelope |
| `config` | object from `src/config/env.ts` | Only source of env values |

Router mounting is fixed in `src/app.ts` by the contract PR: `app.use('/api/v1', authRouter, usersRouter, moviesRouter, reviewsRouter)`. Half B's `movies.routes.ts` and `reviews.routes.ts` start as empty routers exported under those names, so `app.ts` never changes again.

### 3.5 Ports between the halves — `src/contracts/ports.ts`

```ts
// Half B implements, Half A calls (user deletion, E04).
export interface ReviewCascade {
  /** Deletes every review by the user and updates each affected movie's rating summary. Returns how many were deleted. */
  removeAllByUser(userId: string): Promise<number>;
}

// Half B implements, Half A's seed script calls (E04 seed).
export interface CatalogSeeder {
  /** Creates sample movies and reviews by the given users. Must be safe to run twice. */
  seedCatalog(users: { id: string; role: Role }[]): Promise<{ movies: number; reviews: number }>;
}
```

Wiring: `src/contracts/registry.ts` exports `setReviewCascade`, `getReviewCascade`, `setCatalogSeeder`, `getCatalogSeeder`. Half B calls the setters from `src/modules/reviews/index.ts` and `src/modules/movies/index.ts`, which `app.ts` imports once. Until then the getters return the stubs in section 5.

### 3.6 Test helpers that Half A provides — `tests/helpers/`

| Helper | Purpose |
|---|---|
| `setupTestDb()` | Starts `mongodb-memory-server`, clears all collections before each test |
| `createUser({ role? })` → `{ user, token }` | Creates a User and signs a token (Half B uses it to test 401/403) |
| `api()` | `supertest(createApp())` |

### 3.7 Docs

Each half documents its own routes through `defineRoute` with request and response examples. The docs-parity test (Half A) checks every route of both halves. Swagger tag order: System, Auth, Movies, Reviews, Users.

## 4. Who builds what

| Epic / story | Half | Depends on the other half for |
|---|---|---|
| E01.1 Visitors register and log in (incl. skeleton and contract PR) | A | nothing |
| E01.2 Members use their token on protected routes | A | nothing |
| E04.1 Admins list, promote and remove users | A | `ReviewCascade` (stub until B's E03 lands) |
| E04.2 A grader goes from clone to demo (seed, README, CI) | A | `CatalogSeeder` (stub until B lands); B's section of the README via `docs/catalog-and-reviews.md` |
| E02.1 Members add, edit and delete movies | B | contract PR; `authenticate` (test helper token until E01.2) |
| E02.2 Anyone searches, filters, sorts and pages | B | contract PR |
| E03.1 Members review a movie and see its rating update | B | contract PR |
| E03.2 Cascades and my reviews (+ implements `ReviewCascade`, `CatalogSeeder`) | B | contract PR |

## 5. Stubs each half uses until the other lands

| Half | Stub | Where | Replaced when |
|---|---|---|---|
| A | `ReviewCascade` stub returns `0` and deletes nothing | `src/contracts/registry.ts` default | B registers the real one (E03.2) |
| A | `CatalogSeeder` stub returns `{ movies: 0, reviews: 0 }` | `src/contracts/registry.ts` default | B registers the real one (E03.2) |
| A | Tests of user deletion use a spy `ReviewCascade` to assert the call | `tests/unit/users*` | Stays (unit test); an integration test is added at the checkpoint |
| B | Before E01.2 merges: tests sign tokens with `createUser()` from the contract PR's helpers | `tests/helpers/` | No change needed |
| B | `populate('createdBy', 'name')` works as soon as the contract PR's `User` model exists | — | No change needed |

## 6. Rules both partners follow

- Touch only your own folders. A needed change in the other half's folder is a request to the other partner, not a commit.
- Change a contract file (`src/contracts/*`, the signatures in 3.4, `src/app.ts`, `package.json` dependencies) only in a PR both partners approve.
- `package.json`: all runtime and dev dependencies are added in the contract PR. A later dependency goes in its own small PR.
- Conventional commits; test commit before or with its implementation (TDD).
- Each half keeps line coverage of its own folders at 80% or more.

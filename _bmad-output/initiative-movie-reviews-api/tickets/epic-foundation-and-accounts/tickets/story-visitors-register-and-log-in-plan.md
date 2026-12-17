---
title: 'Visitors register and log in on the shared skeleton'
type: feature
ticket: 'story-visitors-register-and-log-in'
created: '2026-12-17'
status: built
baseline_revision: 'f536f399b1fe2e54776c454da29e270aefe04aec'
route: full
route_source: pinned
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-20, E01-REQ-21; INV-2, INV-6, INV-7, INV-8, INV-9, INV-10, INV-11, INV-12; OKR-2, OKR-4

**Problem:** The repo has no code. The partner needs a reviewed skeleton and the shared contract files (pair contract 3.2 to 3.6) before building in parallel, and visitors need to register and log in.

**Approach:** Ship in two branches. `a/contract`: skeleton, contract files, middleware, health, test helpers and their tests. `a/register-login` on top: users model, repository, service, auth module, and the remaining tests.

## Boundaries & Constraints

**Always:** INV-2 (writes need a valid token), INV-6 (every error in the ErrorResponse shape), INV-7 (bcrypt hash only), INV-8 (no `passwordHash` in responses), INV-9 (validate before any DB write), INV-10 (role `user` on register), INV-11 (`defineRoute` documents each route with examples), INV-12 (tests hermetic, in-memory MongoDB). Pair contract wins on paths, names and ownership. Layers per AD-1; ESM with `.js` import suffixes (AD-14); versions exactly as the arch spine Stack table.

**Never:** Touch Half B files other than the three empty routers (`src/modules/movies/movies.routes.ts`, `src/modules/admin/admin.routes.ts`, `src/docs/docs.routes.ts`). No Swagger UI serving, docs-parity test, seed script or CI (Half B). No `GET /users/me` or `UserAdmin` (story 1.2), no reviews (3.1, 3.2), no README (1.3). No push, no merge to master. No real secrets in files.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-01 | Register | POST /auth/register valid name, email, password | 201 AuthResult: user (role user), token, expiresIn | No error expected |
| E01-REQ-02 | Duplicate email | Same email twice (any letter case) | 409 CONFLICT "This email is already registered." | ConflictError |
| E01-REQ-03 | Weak password | "short1", "lettersonly", 73 chars | 400 details path `password`; users count stays 0 | ValidationError |
| E01-REQ-04 | Login | Correct email and password | 200 AuthResult; token verifies with JWT_SECRET | No error expected |
| E01-REQ-05 | Bad credentials | Unknown email; wrong password | 401, same message "Email or password is incorrect." | UnauthorizedError |
| INV-10 | Role injection | Register body has role "admin" | 201, stored role user | Extra key ignored |
| E01-REQ-07, E01-REQ-08 | Token problems | No header; "Bearer abc"; expired; wrong secret; deleted user | 401 UNAUTHORIZED each, on a test route using authenticate | UnauthorizedError |
| E01-REQ-09 | Role guard | authorize("admin") with a user token | 403 FORBIDDEN | ForbiddenError |
| E01-REQ-10 | Health | GET /health | 200 status ok, database connected | No error expected |
| E01-REQ-13 | Unknown route | GET /api/v1/nope | 404 NOT_FOUND ErrorResponse | NotFoundError |
| E01-REQ-14 | Unexpected error | Handler throws plain Error | 500 INTERNAL_ERROR "Something went wrong. Try again.", no stack | errorHandler |
| E01-REQ-15 | Config | JWT_SECRET missing or under 32 chars | Parse throws naming JWT_SECRET | Process exits with message in server |
| E01-REQ-20 | Contract | Import every `src/contracts/*` name; MovieRatings and ReviewCascade defaults | Names exist; stubs follow contract section 5 | — |
| E01-REQ-21 | Partner routers | GET /ping added to each router, call via createApp() | 200 at /api/v1/ping (movies, admin) and /ping (docs) | — |
| INV-7, INV-8 | Hash handling | Register, then read DB and response | DB holds bcrypt hash; response has no passwordHash | — |
| INV-11 | Route docs | openApiRegistry after app build | Operations for /health, /auth/register, /auth/login with examples | — |
| E01-REQ-16..18 | Scripts | npm test, test:coverage, lint, typecheck | All exit 0; coverage printed | — |

</frozen-after-approval>

## Code Map

- `_bmad-output/.../pair-contract-movie-reviews-api.md` -- sections 3.2 to 3.6 and 5 define every file, export and signature; wins on conflict.
- `_bmad-output/.../arch-spine-movie-reviews-api.md` -- Stack versions, AD-1..AD-15, ERD (User: email unique lowercase, name 1-60, passwordHash select false, role).
- `.gitignore` (master) -- already ignores node_modules, dist, coverage, .env.
- Greenfield: no `src/` or `package.json` exists on master. Express 5 forwards async rejections; `req.query` is read-only so validate stores on `req.validated`.

## Tasks & Acceptance

**Execution (branch `a/contract`):**
- [x] `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `vitest.config.ts`, `.env.example` -- tooling and every stack dependency and script -- E01-REQ-16..18
- [x] `tests/unit/config.test.ts`, `src/config/env.ts` -- zod config; names the bad variable -- E01-REQ-15
- [x] `tests/unit/errors-and-handler.test.ts`, `src/common/errors/*`, `src/common/middleware/{error-handler,not-found}.ts` -- error hierarchy, 11000 to 409, 500 text -- E01-REQ-13, E01-REQ-14
- [x] `tests/unit/paging.test.ts`, `src/common/http/paging.ts` -- parsePaging, toPage -- paging rule
- [x] `src/common/openapi/*`, `src/common/http/define-route.ts`, `src/common/middleware/validate.ts`, `src/contracts/{dto,schemas}.ts` -- registry, validation, route docs, path form -- INV-9, INV-11
- [x] `src/contracts/{ports,registry,movie-schema}.ts` -- ports, default stubs, single Movie model -- E01-REQ-20
- [x] `src/common/middleware/auth.ts` (+ `src/common/auth/token.ts`, `src/common/auth/user-lookup.ts`) -- authenticate, authorize, assertOwnerOrAdmin -- E01-REQ-07..09
- [x] `src/db/connect.ts`, `src/app.ts`, `src/server.ts`, empty partner routers, `GET /health`, `tests/helpers/*` -- mount paths, health, harness -- E01-REQ-10, E01-REQ-21
- [x] tests for all of the above that do not need register/login -- Verification table

**Execution (branch `a/register-login`):**
- [x] `src/modules/users/{user.model,user.repository,user.service,user.mapper}.ts` -- User, bcrypt, DTO without hash -- INV-7, INV-8
- [x] `src/modules/auth/{auth.schemas,auth.service,auth.controller,auth.routes}.ts`, `src/modules/auth/index.ts` -- register and login via defineRoute -- E01-REQ-01..05, INV-10
- [x] auth, mongoose-backed and docs tests -- remaining Verification rows

**Acceptance Criteria:**
- E01-REQ-16, OKR-2: WHEN `npm test` runs, the suite shall pass with no external database or network after the first MongoDB binary download.
- E01-REQ-17, OKR-4: WHEN `npm run test:coverage` runs, it shall print line coverage for `src/` and exit 0.
- E01-REQ-18: WHEN `npm run lint` and `npm run typecheck` run on either branch, both shall exit 0.
- E01-REQ-20: WHEN `src/contracts/` is listed, it shall hold dto, schemas, ports, registry and movie-schema with all contract names.

## Implementation Notes

Built directly (no subagents available): tests first for each unit, then code. Two branches: `a/contract` (skeleton, contract files, tests) and `a/register-login` (users, auth, remaining tests). Decisions and deviations:

- **Auth files split:** `authenticate`, `authorize` in `src/common/middleware/`, `assertOwnerOrAdmin`, `token.ts`, `user-lookup.ts` in `src/common/auth/`; `src/common/index.ts` is a barrel of the 3.4 platform API. Pair contract names no paths for these.
- **Half A routers created empty on the contract branch** (`auth.routes.ts`, `users.routes.ts`, `reviews.routes.ts`) so `app.ts` is final from the contract PR (contract 3.4); auth is filled on the second branch.
- **`authenticate` before the User model exists:** on `a/contract` it read the `users` collection directly; on `a/register-login` `user-lookup.ts` calls `userRepository.findRoleById`.
- **Health** is served at `/health` and `/api/v1/health` (one `defineRoute`, mounted twice); 503 `{status: degraded, database: disconnected}` when the DB is down.
- **Check order:** token (`authenticate`), then input (`validate`), then role (`authorize`), then handler, as pair contract 3.1 and EXPERIENCE.md require. The first build ran role before input; fixed in Improvement round 1.
- **Config:** `NODE_ENV` added as an optional key; config keys keep the env var names (`config.JWT_SECRET`). `JWT_EXPIRES_IN` must be a duration with unit.
- **Extra contract exports:** `defaultMovieRatings`, `defaultReviewCascade` (reset in tests); `objectIdSchema`/`idParamsSchema` in `src/common/http/object-id.ts`; `pagingQuerySchema`; `PageSchema(item, name)` and `PageMetaSchema` in `schemas.ts`.
- **Default `MovieRatings`** uses one pipeline `updateOne` with `updatePipeline: true` and `timestamps: false`.
- **Coverage** excludes `src/server.ts` (process entry: listen, signals).
- Email is lowercased in zod and the model; password byte length (not chars) is capped at 72 for bcrypt; `Password` messages follow EXPERIENCE.md voice.
- Fresh clone check done by hand on `a/contract`: `npm ci && npm test` passes; `node dist/server.js` without `JWT_SECRET` exits 1 naming it.

## Plan Change Log

## Review Triage Log

Quick review, inline (no subagents), pass 1 over the diff since baseline.

| Verdict | Route | Finding and evidence |
|---|---|---|
| medium | defer | Health at both `/health` and `/api/v1/health` may trip Half B's docs-parity test if it walks the Express route table: the OpenAPI path is `/health` only. Settle with the partner when the parity test exists. |
| low | reject | `errorHandler` maps only `entity.parse.failed` and `entity.too.large` body-parser errors; other 4xx body-parser errors become 500. Unreachable now: `express.json` ignores other content types and charsets are utf-8. Fix would add branches. |
| false | reject | "Login password has no max length, so bcrypt truncation lets 72-byte-equal passwords match." Registration caps at 72 bytes, so every stored hash is of a full password; login compares truncated input only against passwords at most 72 bytes. |
| false | reject | "`req.body ?? {}` lets a GET with a body schema pass." Missing body parses against the object schema and fails on required fields (test: `POST /auth/register` with no body gives 400). |
| low | reject | `authorize` 403 message is generic when roles are not just admin; no route uses it yet (story 1.2 and later set their own messages via `assertOwnerOrAdmin`). |

## Design Notes

- `authenticate` loads the user through `src/common/auth/user-lookup.ts`, which calls `userRepository.findRoleById` (users module; selects only `role`). The role is read from the database on every request (AD-4). On `a/contract` alone, before the User model existed, the same file read the `users` collection directly with a role projection; the repository replaced that on this branch.
- Contract-branch test routes for auth use `defineRoute` on a throwaway Router in tests, so no production route is added.
- Config is a pure `parseEnv(env)` plus an exported `config` parsed at import; the `server.ts` entry catches the error, prints the variable name and exits 1. Tests set env in `tests/setup-env.ts`.
- Tests use `BCRYPT_ROUNDS=4`.

## Verification

**Commands:**
- `npm run lint` -- expected: exit 0
- `npm run typecheck` -- expected: exit 0
- `npm test` -- expected: all pass
- `npm run test:coverage` -- expected: exit 0, line coverage printed

## Improvement round 1

Code review of story 1.1 found these; each is fixed with a test written first.

| Finding | Branch | Fix |
|---|---|---|
| Check order was token, role, input; contract 3.1 and EXPERIENCE.md say token, input, permission | `a/contract` | `defineRoute` now runs `authenticate`, `validate`, `authorize`. Test: admin-only route, user token, invalid id gives 400; valid id gives 403. Deviation note removed from this plan. |
| Malformed id message was "Request is invalid." | `a/contract` | A failed `params` part uses its first issue as `error.message` ("id must be a valid id."), `details` kept. EXPERIENCE.md wording is the literal "id", not parameterised, so `idParamsSchema` keeps it. Test with `idParamsSchema`. |
| `movie-schema.ts` compiles the model on import, so Half B cannot add methods or virtuals afterwards | `a/contract` | Header comment fixed. Rule: Half B keeps movie behaviour in its repository and mapper; a schema change goes into `src/contracts/movie-schema.ts` by a PR both partners approve. Regression test for fields, indexes and "method added later never reaches the model". Pair contract 3.6 amended, version 3.1. |
| `req.validated` unset on routes without input | `a/contract` | `defineRoute` always runs `validate`, so `req.validated` is at least `{}`. Test. |
| Empty `ADMIN_EMAIL=` or `ADMIN_PASSWORD=` failed config | `a/contract` | Empty string is treated as unset. Test. |
| Path-less validation issue always reported path `body` | `a/contract` | `toDetails` and `parseOrThrow` take the failing part (params, query, body). Test. |
| Pair contract notes missing: real `AppError` signature, `/health` double mount, `PageSchema` factory | `a/contract` | Section 3.4 amended in contract version 3.1. |
| AD-1 (blocking): `auth.routes.ts` built the repository and services | `a/register-login` | New `src/modules/auth/index.ts` composition root (repository, user service, auth service, controller) with a comment explaining the pattern for later modules. Routes import only the controller, schemas, `defineRoute` and error schemas. `BAD_CREDENTIALS_MESSAGE` moved to `auth.schemas.ts`. `tests/unit/module-layering.test.ts` fails if any `*.routes.ts` imports a service, repository, model or config. No other route in this branch built services. |
| Password: byte check hid the character limit from OpenAPI and the message was inaccurate for multibyte text | `a/register-login` | `.max(72)` added next to the 72-byte check (OpenAPI shows `maxLength: 72`); one message for all length problems: "Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit." Tests with a multibyte password at 72 and 73 bytes, in schema and API tests. Rules live in `src/modules/users/password-rules.ts`. |
| Non-HTTP callers could pass a password over 72 bytes to `createUser` | `a/register-login` | `createUser` throws `ValidationError` (detail path `password`) before hashing. Test. |
| Design Note said user-lookup reads the raw `users` collection | `a/register-login` | Design Notes and Implementation Notes updated: it calls `userRepository.findRoleById`. |

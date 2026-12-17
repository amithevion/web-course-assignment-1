---
title: 'Visitors register and log in on the shared skeleton'
type: feature
ticket: 'story-visitors-register-and-log-in'
created: '2026-12-17'
status: in-progress
baseline_revision: 'f536f399b1fe2e54776c454da29e270aefe04aec'
route: full
route_source: pinned
risk: high
review: ''
review_source: ''
lenses_ran: []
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
- [ ] `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `vitest.config.ts`, `.env.example` -- tooling and every stack dependency and script -- E01-REQ-16..18
- [ ] `tests/unit/config.test.ts`, `src/config/env.ts` -- zod config; names the bad variable -- E01-REQ-15
- [ ] `tests/unit/errors-and-handler.test.ts`, `src/common/errors/*`, `src/common/middleware/{error-handler,not-found}.ts` -- error hierarchy, 11000 to 409, 500 text -- E01-REQ-13, E01-REQ-14
- [ ] `tests/unit/paging.test.ts`, `src/common/http/paging.ts` -- parsePaging, toPage -- paging rule
- [ ] `src/common/openapi/*`, `src/common/http/define-route.ts`, `src/common/middleware/validate.ts`, `src/contracts/{dto,schemas}.ts` -- registry, validation, route docs, path form -- INV-9, INV-11
- [ ] `src/contracts/{ports,registry,movie-schema}.ts` -- ports, default stubs, single Movie model -- E01-REQ-20
- [ ] `src/common/middleware/auth.ts` (+ `src/common/auth/token.ts`, `src/common/auth/user-lookup.ts`) -- authenticate, authorize, assertOwnerOrAdmin -- E01-REQ-07..09
- [ ] `src/db/connect.ts`, `src/app.ts`, `src/server.ts`, empty partner routers, `GET /health`, `tests/helpers/*` -- mount paths, health, harness -- E01-REQ-10, E01-REQ-21
- [ ] tests for all of the above that do not need register/login -- Verification table

**Execution (branch `a/register-login`):**
- [ ] `src/modules/users/{user.model,user.repository,user.service,user.mapper}.ts` -- User, bcrypt, DTO without hash -- INV-7, INV-8
- [ ] `src/modules/auth/{auth.schemas,auth.service,auth.controller,auth.routes}.ts`, `src/modules/auth/index.ts` -- register and login via defineRoute -- E01-REQ-01..05, INV-10
- [ ] auth, mongoose-backed and docs tests -- remaining Verification rows

**Acceptance Criteria:**
- E01-REQ-16, OKR-2: WHEN `npm test` runs, the suite shall pass with no external database or network after the first MongoDB binary download.
- E01-REQ-17, OKR-4: WHEN `npm run test:coverage` runs, it shall print line coverage for `src/` and exit 0.
- E01-REQ-18: WHEN `npm run lint` and `npm run typecheck` run on either branch, both shall exit 0.
- E01-REQ-20: WHEN `src/contracts/` is listed, it shall hold dto, schemas, ports, registry and movie-schema with all contract names.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- `authenticate` loads the user through `src/common/auth/user-lookup.ts`, which reads the `users` collection by `mongoose.connection.collection('users')` with a `{ projection: { role: 1 } }` query. This keeps the contract PR free of the User model (Half A's users module arrives in the second branch) and still reads the role from the database each request (AD-4).
- Contract-branch test routes for auth use `defineRoute` on a throwaway Router in tests, so no production route is added.
- Config is a pure `parseEnv(env)` plus an exported `config` parsed at import; the `server.ts` entry catches the error, prints the variable name and exits 1. Tests set env in `tests/setup-env.ts`.
- Tests use `BCRYPT_ROUNDS=4`.

## Verification

**Commands:**
- `npm run lint` -- expected: exit 0
- `npm run typecheck` -- expected: exit 0
- `npm test` -- expected: all pass
- `npm run test:coverage` -- expected: exit 0, line coverage printed

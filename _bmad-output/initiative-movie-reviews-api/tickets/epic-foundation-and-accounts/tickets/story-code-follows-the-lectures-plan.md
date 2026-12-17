---
title: 'The code follows the course lectures layout and test tooling'
type: refactor
ticket: 'story-code-follows-the-lectures'
created: '2026-12-17'
status: built
baseline_revision: 'd0e8a856da97f3a0a277a53ae292a500edf29875'
route: full
route_source: pinned
risk: high
review: quick
review_source: pinned
lenses_ran: [self-review]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-25, E01-REQ-26, E01-REQ-27, E01-REQ-28, E01-REQ-29, E01-REQ-30, E01-REQ-31, E01-REQ-32; OKR-2, OKR-4; INV-11, INV-12

**Problem:** The source uses a modules layout with repositories, services built by factories and Vitest. The course lectures teach routes, controllers (with a generic `BaseController`), models, an `initApp()` promise, Jest with ts-jest and supertest, `.testenv`, and a CommonJS build.

**Approach:** Move the code to the lecture layout with `git mv`, fold repositories into controllers, services and models, add `initApp()`, port every Vitest test to Jest, and update the pair contract, arch spine and README. No route changes behavior.

## Boundaries & Constraints

**Always:** INV-11 (every route documented; parity test stays), INV-12 (tests need no network or external DB: `mongodb-memory-server`). Same status codes and bodies for every route. `lectures.md` wins over older planning text. Coverage stays at or above 80% lines.

**Never:** Implement Half B routes or controllers (their routers stay empty). Skip or delete tests. Change story 1.6 behavior (refresh tokens, `bcrypt`, `JWT` header scheme) or 3.3 (PUT).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-25 | Layout | list `src/` | `app.ts`, `server.ts`, `routes/`, `controllers/`, `models/`, `middleware/`; no `src/modules/` | layering test fails |
| E01-REQ-26 | Base controller | read `base_controller.ts` | generic class with `model`; users and reviews controllers extend it | test fails |
| E01-REQ-27 | App promise | `await initApp()` | resolves an Express app after MongoDB connects | rejects when MongoDB is unreachable |
| E01-REQ-28/29 | Jest | `npm test`, `npm run test:coverage` | all `src/tests/**/*.test.ts` pass in band; `coverage/lcov-report/index.html` written | CLI |
| E01-REQ-30 | Test env | `NODE_ENV=test` | config reads `.testenv`, else `.env` | unit test |
| E01-REQ-31/32 | Scripts | `npm run devstart` | nodemon runs `src/server.ts` through ts-node | manual run |
| Docs 404 | `/api-docs/%5Cindex.html`, `/api-docs/index.html.` | request | 404 ErrorResponse | — |
| Behavior | every earlier API test, ported | same requests | same status codes and bodies | — |

</frozen-after-approval>

## Code Map

- `src/modules/{auth,users,reviews}` -- controllers, services, repositories, models, schemas, mappers: folded into `src/controllers`, `src/models`, `src/services`, `src/schemas`.
- `src/common/*` -- becomes `src/middleware` (auth, validate, error handler, not found) and `src/utils` (errors, defineRoute, openapi registry, paging, object id, messages).
- `src/contracts/movie-schema.ts` -- becomes `src/models/movie_model.ts`; `src/contracts/{dto,ports,registry,schemas}.ts` stay.
- `src/modules/register-ports.ts` -- becomes `src/services/register_ports.ts` (`registerHalfAPorts`).
- `src/docs/docs.routes.ts` -- becomes `src/routes/docs_routes.ts`; other `src/docs/*` stay.
- `tests/**` -- `git mv` to `src/tests/**`, ported to Jest.

## Tasks & Acceptance

**Execution:**
- [x] Tooling: Jest, ts-jest, ts-node, nodemon; CommonJS tsconfig; drop Vitest and tsx; `.testenv`; scripts
- [x] Moves with `git mv`: routes, models, middleware, utils, tests
- [x] `BaseController`; users, auth and reviews controllers; services
- [x] `initApp()`, `server.ts`, global Jest setup with in-memory MongoDB
- [x] Port every test to Jest; layering test rewritten
- [x] Docs router stock-file check normalises `\` and trailing dots and spaces
- [x] Pair contract 4.0, arch spine notes, README, readme-map test

**Acceptance Criteria:**
- E01-REQ-25..32 as in the matrix.
- INV-11: the parity test passes. INV-12: tests start no external service.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npx prettier --check .` exit 0; `npm run build && node dist/server.js` and `npm run devstart` start.

## Implementation Notes

Decisions made without the user (the run was non-interactive, no subagents):

- Kept `src/common/` (errors, `defineRoute`, OpenAPI registry, paging, object id, messages, password rules) instead of a new `src/utils/`: Half B already imports `../common`, and the folder stays small. Request schemas moved to `src/schemas/`; messages merged into `src/common/messages.ts`.
- CommonJS through `module: node16` with no `"type": "module"`, `isolatedModules` on (ts-jest transpiles per file; `npm test` runs `tsc --noEmit` first), `verbatimModuleSyntax` dropped, extensionless relative imports. `tsconfig.build.json` sets `rootDir` `src` and excludes `src/tests`, so `npm start` runs `tsc -p tsconfig.build.json && node dist/server.js` (the lecture runs plain `tsc`). `ts-node.files` is on so the global Express types load under `npm run devstart`.
- `testMatch` is `**/?(*.)+(test).ts` (the lecture pattern without `spec`), so only `.test.ts` files count (E01-REQ-29).
- `connectDb` passes `runtimeAdapters: { os }` to the MongoDB driver: inside Jest's sandbox the driver's dynamic `import('os')` fails and the server then rejects the handshake.
- One in-memory MongoDB for the whole run (Jest global setup and teardown); `setupTestDb()` calls `initApp()` and cleans the collections before and after each test. `.testenv` holds a placeholder `MONGODB_URI`; the global setup's value wins because dotenv never overrides.
- `BaseController<T>` holds `model` and `notFoundMessage`; `getAll`, `getById`, `create`, `update`, `del` plus the overridable `toDto`, `listFilter`, `listSort`. `ReviewsController` and `UsersController` extend it. `AuthController` and `HealthController` are plain classes: they are not resources. Review rules are public methods of `ReviewsController` (`createReview`, `updateReview`, ...) that the handlers wrap, so tests need no HTTP. A `HealthController` was added so routes import no `db` module.
- Services kept: `token_service`, `user_service` (user creation, credentials, lookup, `userAdmin`), `review_service` (rating totals, cascade, `reviewCascade`), `register_ports`. `userAdmin` and `UserAdmin` moved to `user_service.ts`.
- The docs router moved to `src/routes/docs_routes.ts`; the layering test lets only that file read `src/docs`. The docs-layering test now checks both places.
- The `registerHalfBPorts()` file is `src/services/register_half_b_ports.ts`; Half B also gets `src/schemas/movie_schemas.ts`, `admin_schemas.ts` and `src/services/movie_service.ts` in the contract. Test files keep their kebab-case names.
- Tests that targeted removed layers were ported (repository tests to model and service tests, service tests with fakes to controller and service tests on the in-memory database with a fake `MovieRatings`); 529 tests became 568.

## Plan Change Log

## Review Triage Log

No review subagent was available, so the quick lens was a self-review of the diff against the acceptance criteria. Verdicts: none high or medium. low: `BaseController.create` and `update` pass the body to Mongoose without mapping, so a Mongoose `ValidationError` would answer 500; no route uses them yet (reviews and users override or do not expose them) and Half B's controllers validate through `defineRoute` first, so it is left as is.

## Design Notes

- Routes stay thin `defineRoute` descriptions; controllers are classes instantiated once (`export const reviewsController = new ReviewsController()`) and bound in the route file, as lecture 01 C does.
- Services keep only shared logic: token helpers, user lookup and creation (also used by `UserAdmin`), rating totals and the review cascade.

## Verification

**Commands:**
- `npm run lint && npm run typecheck && npm test && npm run test:coverage && npx prettier --check .` -- expected: exit 0
- `npm run build && node dist/server.js` and `npm run devstart` -- expected: server listens

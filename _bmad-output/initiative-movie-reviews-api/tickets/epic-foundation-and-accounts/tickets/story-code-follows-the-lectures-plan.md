---
title: 'The code follows the course lectures layout and test tooling'
type: refactor
ticket: 'story-code-follows-the-lectures'
created: '2026-12-17'
status: in-progress
baseline_revision: 'd0e8a856da97f3a0a277a53ae292a500edf29875'
route: full
route_source: pinned
risk: high
review: ''
review_source: ''
lenses_ran: []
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
- [ ] Tooling: Jest, ts-jest, ts-node, nodemon; CommonJS tsconfig; drop Vitest and tsx; `.testenv`; scripts
- [ ] Moves with `git mv`: routes, models, middleware, utils, tests
- [ ] `BaseController`; users, auth and reviews controllers; services
- [ ] `initApp()`, `server.ts`, global Jest setup with in-memory MongoDB
- [ ] Port every test to Jest; layering test rewritten
- [ ] Docs router stock-file check normalises `\` and trailing dots and spaces
- [ ] Pair contract 4.0, arch spine notes, README, readme-map test

**Acceptance Criteria:**
- E01-REQ-25..32 as in the matrix.
- INV-11: the parity test passes. INV-12: tests start no external service.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npx prettier --check .` exit 0; `npm run build && node dist/server.js` and `npm run devstart` start.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- Routes stay thin `defineRoute` descriptions; controllers are classes instantiated once (`export const reviewsController = new ReviewsController()`) and bound in the route file, as lecture 01 C does.
- Services keep only shared logic: token helpers, user lookup and creation (also used by `UserAdmin`), rating totals and the review cascade.

## Verification

**Commands:**
- `npm run lint && npm run typecheck && npm test && npm run test:coverage && npx prettier --check .` -- expected: exit 0
- `npm run build && node dist/server.js` and `npm run devstart` -- expected: server listens

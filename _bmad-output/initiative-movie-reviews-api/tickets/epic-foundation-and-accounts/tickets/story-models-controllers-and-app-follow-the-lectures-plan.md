---
title: 'Models, controllers, common middleware, app and server follow the lectures'
type: refactor
ticket: '9'
created: '2026-12-17'
status: built
baseline_revision: 'd86a5183dbf0ca4e4439d6b51c720eacc50f5834'
route: full
route_source: pinned
risk: high
review: quick
review_source: pinned
lenses_ran: [self-review]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-65, E01-REQ-66, E01-REQ-67, E01-REQ-68, E01-REQ-69, E01-REQ-70, E01-REQ-71, E01-REQ-72, E01-REQ-73, E01-REQ-74, E01-REQ-75, E01-REQ-76, E01-REQ-77, E01-REQ-78, E01-REQ-79, E01-REQ-80, E01-REQ-81, E01-REQ-82, E01-REQ-83, E01-REQ-84, E01-REQ-85, E01-REQ-86, E01-REQ-87, E01-REQ-88, E01-REQ-89, E01-REQ-90, E01-REQ-91, E01-REQ-92; OKR-2, OKR-4; INV-8, INV-11, INV-12

**Problem:** Models, controllers, middleware, the app module and the server use names and shapes that the lecture decks do not show (`ReviewModel`, `passwordHash`, `create`, `initApp()`, `src/middleware/`, `req.validated`). Amit wants the decks followed strictly (checklist rows F4, F6, F10, A1-A3, A5, A7, A8, A11, C1-C3, C6, C7, C9, C10, C13, C15, M1-M4, M7-M9, D4).

**Approach:** Apply Batch 2 of `lectures-checklist.md` section 4: default-exported models with `I<Entity>` interfaces, the lecture `BaseController` plus `createController`, `reviewController` and `userController`, plain auth handlers, middleware moved to `src/common/` with `validate` writing parsed input back to the request, an app module that exports the promise, and the slide `server.ts`. No HTTP change.

## Boundaries & Constraints

**Always:** INV-8 (`password` and `refresh_tokens` stay `select: false` and out of every DTO). INV-11 (docs-parity and examples tests stay green). INV-12 (tests use the local MongoDB). Keep every existing assertion about HTTP behavior; tests change only in imports, names and how they obtain the app. Write the tests of new shapes before or with the code. Record every deviation from the checklist in `lectures.md` and in Implementation Notes.

**Never:** Change an HTTP path (`/api/v1` stays), method, status, body, error shape or `req.user` shape. Start Batch 3 (route files, `defineRoute` replacement, `src/routes/index.ts`), the API batch (`sendError`, `{ status: 'fail' }`, `_id` claims, header refresh, plain-array lists, `GET /`) or Batch 4 (test restructure). Skip, disable or weaken a test; only tests of deleted code (`initApp`, `createApp`, `connectDb`, `req.validated`) are replaced by tests of the new code. Commit AI attribution lines.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-65, E01-REQ-66, E01-REQ-67, E01-REQ-68 | Models | import `models/*` | default-exported `Review`, `User`, `Movie`; `IReview`, `IUser`, `IMovie`; no schema exports; `password` and `refresh_tokens` not selected by default | unit test fails |
| E01-REQ-69, E01-REQ-70, E01-REQ-71 | Base controller | `createController(Model).post` with a body | 201 and the saved document; `notFoundMessage` overridable | save error is logged and rethrown |
| E01-REQ-72, E01-REQ-73, E01-REQ-74, E01-REQ-75 | Resource controllers | import `review_controller`, `user_controller` | default-exported instances extending `BaseController`; `(req, res)` handlers read `req.*` | unit test fails |
| E01-REQ-76, E01-REQ-77 | Auth handlers | `register`, `login`, `logout`, `refresh` with a fake request | same bodies, statuses and errors as before; each logs its name | n/a |
| E01-REQ-78, E01-REQ-79, E01-REQ-80 | Middleware move | read `src/` | middleware files in `src/common/`; no `src/middleware/`, no `src/db/` | unit test fails |
| E01-REQ-81, E01-REQ-82 | Validate | request with a `page=2` query and an id param | `req.query.page` is the number 2, `req.params` and `req.body` hold parsed values; no `req.validated` | invalid input: 400 as before |
| E01-REQ-83, E01-REQ-84, E01-REQ-85, E01-REQ-86 | App promise | `await appPromise` | the Express app; `mongoose.connection.readyState` is 1; ports registered; no `initApp`, `createApp`, `API_PREFIX` | MongoDB down: the promise rejects |
| E01-REQ-87 | Server | read `server.ts` | `appPromise.then(app => app.listen(port))` only | unit test fails |
| E01-REQ-88 | Health | `GET /health` | 200 `ok`/`connected`; 503 when the connection is closed | n/a |
| E01-REQ-89, E01-REQ-90 | Services | register a user | stored `password` is a bcrypt hash made with `new User().save()`; no `hashSync` | duplicate email: 409 as before |
| E01-REQ-91 | Same HTTP behavior | `npm test` | all API tests pass with the same assertions | n/a |
| E01-REQ-92 | Docs | read README, `lectures.md`, pair contract | new names, `appPromise` | docs test fails |
| INV-8 | No secrets in responses | login, register, `GET /users/me` | no `password`, `refresh_tokens`, hash | test fails |
| INV-11, INV-12 | Docs and DB | `npm test` | parity passes; DB is `movie-reviews-test` | n/a |

</frozen-after-approval>

## Code Map

- `src/models/{review,user,movie}_model.ts` -- rename to `IReview`/`IUser`/`IMovie`, default `Review`/`User`/`Movie`, schema private, `import mongoose from 'mongoose'`; User fields `password`, `refresh_tokens`. Imported by `controllers/*`, `services/*`, `contracts/registry.ts`, 25 test files.
- `src/controllers/base_controller.ts` -- slide form, `post`, `createController` default export, `notFoundMessage` field; reads `req.params/body/query`. `reviews_controller.ts` -> `review_controller.ts`, `users_controller.ts` -> `user_controller.ts` (`git mv`), `auth_controller.ts` plain functions, `health_controller.ts` reads `mongoose.connection.readyState`.
- `src/middleware/*` -> `src/common/{auth_middleware,error_handler,not_found,validate}.ts`; `common/index.ts`, `common/paging.ts`, `common/define_route.ts` imports follow; `define_route.ts` loses `validated` from `RouteRequest` (its replacement is Batch 3). `common/express.d.ts` loses `validated`.
- `src/app.ts` -- the promise (`export =`), `body-parser`, `API_PREFIX` private; `src/server.ts` -- slide code; `src/db/connect.ts` -- deleted.
- `src/services/{user,review}_service.ts`, `register_ports.ts`, `contracts/registry.ts` -- model names and fields; no `decoyHash`.
- Tests: `helpers/db.ts` (`appPromise`, `mongoose.connection.close()`), `helpers/{factories,auth,reviews}.ts`, `api/app.test.ts`, `api/docs*.test.ts`, `integration/*`, `unit/{auth-controller,users-controller,define-route,layering,readme-map,contracts,contract-docs,route-docs,reviews-route-docs}.test.ts`; `integration/db-connect.test.ts` deleted (replaced inside `app.test.ts`).
- Docs: README, `lectures.md`, pair contract (3.4, 3.5, 3.6, ownership paths), checklist rows, epic, this ticket.

## Tasks & Acceptance

**Execution:**
- [x] `src/tests/unit/structure.test.ts` -- tests for file layout, model exports and fields, controller exports, middleware location, `server.ts`, no `hashSync` -- tests first, must fail
- [x] `src/models/*` -- lecture shape and field names -- E01-REQ-65 to E01-REQ-68
- [x] `src/controllers/*` -- BaseController, resource controllers, plain auth handlers, health -- E01-REQ-69 to E01-REQ-77, E01-REQ-88
- [x] `src/common/*`, delete `src/middleware/` -- move, `validate` writes back, `define_route` and `express.d.ts` lose `validated` -- E01-REQ-78 to E01-REQ-82
- [x] `src/app.ts`, `src/server.ts`, delete `src/db/` -- app promise and slide server -- E01-REQ-83 to E01-REQ-87
- [x] `src/services/*`, `src/contracts/registry.ts` -- names, fields, `new User().save()`, no decoy -- E01-REQ-89, E01-REQ-90
- [x] `src/tests/**` -- port to the new names and the promise; keep every assertion -- E01-REQ-91
- [x] README, `lectures.md`, pair contract, checklist, epic and ticket notes -- docs agree -- E01-REQ-92

**Acceptance Criteria:**
- E01-REQ-83: WHEN a test awaits `appPromise`, it shall receive an Express app and `mongoose.connection.readyState` shall be 1.
- E01-REQ-91: WHEN `npm test` runs, every API test of stories 1.1 to 1.8 shall pass with the same assertions.
- E01-REQ-80: The repository shall contain neither `src/middleware/` nor `src/db/`.
- INV-8: WHEN a client registers, logs in or reads its profile, the response shall hold no `password`, hash or `refresh_tokens`.
- INV-12: `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0.

## Implementation Notes

Decisions made without the user (the run was non-interactive, no subagents; implemented directly):

- The structure test (`src/tests/unit/structure.test.ts`) was written before the code but first ran after it: the renames break `tsc`, so no red run in between would have told more. It checks the source text of the models, controllers, middleware location, `app.ts`, `server.ts`, the services and the docs.
- `app.ts` follows the checklist snippet, with two changes: it keeps `reject(err)` after logging (the slide only logs), so a failed connect stops the server with exit code 1 and a test sees the failure; and `API_PREFIX` stays as a private constant because the mounts do not change until the API batch.
- `server.ts` is the slide code, so the old SIGINT/SIGTERM shutdown is gone.
- The `hashSync` decoy is gone, but the test "no timing shortcut" in `user-service.test.ts` (kept, not weakened) still needs a bcrypt compare for an unknown email, so the decoy was first made with the async `bcrypt.hash` on first use; improvement round 1 replaced that with a precomputed constant. The checklist (D4, "no decoy hash") and the API batch (U2) can still drop it; the checklist row says so.
- `validate` now writes the parsed params, query and body back; `req.validated` and its types are gone. `RouteRequest` in `define_route.ts` lost the three schema type parameters (it is replaced in Batch 3). Handlers that page read `parsePaging(req.query)`, which parses the already parsed numbers again.
- `req.user!` is used in the controllers (the type is optional because public routes have none). `req.user` stays `{ id, role }`: the `_id` form is U6 in the API batch.
- `BaseController.notFoundMessage` default is `'Not found'` (checklist) without the final period; no route reaches it (the review and user controllers override it).
- `package.json` is unchanged. `body-parser` is used now, so a form-encoded body is parsed as well as JSON (K11); an API test pins it.
- Tests that used `createApp()` only to register routes now import the route files directly (unit); tests that need the app await `appPromise` through `setupTestDb()`. `db-connect.test.ts` is replaced by assertions in `app.test.ts` (connected state, database name, rejection when MongoDB is down). The "reuses mongoose.models.Movie" case in `movie-schema.test.ts` is replaced by a check that the model is registered under `Movie`, because the registration guard is gone by the requirement.
- `docs-parity-drift.test.ts` runs on the one shared app now: each case adds a route to `app.router.stack` and removes it again.
- The README, `lectures.md` (new "Kept deviations (story 1.9)" table), the pair contract (4.3, with the Half B controller file name `movie_controller.ts` and no `admin_controller.ts`), the arch spine's scaffold and ERD names, the checklist rows (DONE in batch 2; A7 left for Batch 3, C4, C15 and D4 partly) and the epic were updated.
- Checks (local MongoDB running): `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0; 58 suites, 746 tests (was 58 and 723); line coverage 98.30% (was 98.28%). `node dist/src/server.js` starts, answers `/health` and exits with code 1 and the error when MongoDB is unreachable.

## Plan Change Log

## Review Triage Log

No review subagent was available (the run forbids subagents), so the quick lens was a self-review of the diff against the plan. Verdicts: 0 high, 1 medium, 2 low, 0 false.

| Verdict | Route | Evidence |
|---|---|---|
| medium | patch | The first draft dropped the decoy hash, which made login for an unknown email faster than for a known one and failed the existing timing test. Fixed with the lazy async decoy (see Implementation Notes). |
| low | rejected | `req.user!` hides a missing `authenticate`. Every route that reaches these handlers has `auth: 'user'`, and the middleware tests pin that; a guard would repeat `authenticate`. |
| low | rejected | A rejected app promise that nobody awaits (a test file that imports `app.ts` and never awaits it) would be an unhandled rejection. No test file does that: unit tests import the route files instead. |

## Design Notes

- Checklist wins over the ticket wording where they differ. `req.user` stays `{ id, role }` (its `_id` form is the API batch, U6).
- `validate` sets `req.query` with `Object.defineProperty` because Express 5 defines it as a getter on the prototype. Handlers that page read `parsePaging(req.query)`: it parses the already parsed numbers again and returns `skip`.
- The app module is one promise created at import. Tests that need the app `await appPromise` and close the connection in `afterAll`; a test that needs an app per case adds a route and removes it (`router.stack.pop()`), as the partner-router tests already do.

## Verification

**Commands:**
- `npx jest src/tests/unit/structure.test.ts` -- expected: fails before the change, passes after
- `npm run lint && npm run typecheck && npx tsc && npx prettier --check . && npm test` -- expected: exit 0
- `uv run _bmad/method/scripts/tickets.py --project-root . trace` -- expected: clean

## Improvement round 1

Review of the built story gave two blocking findings and five non-blocking ones. All are fixed.

| # | Finding | Fix |
|---|---|---|
| 1 | Blocking: `createReview` used `Review.create({...})` though row M9 was marked done | `await new Review({...}).save()` in `src/controllers/review_controller.ts`; the 11000 duplicate catch is kept. A grep of `src` (not tests) finds no other `Model.create(` (`factories.ts` is a test helper) |
| 2 | Blocking: README said contract version 4.2 and gave Half B `movies_controller.ts` and `admin_controller.ts` | README pair-split section now matches contract 4.3 (version 4.3, `movie_controller.ts` only, and the same Half A files and folders). `readme-map.test.ts` now reads the contract version and its "Files owned" row, so the README cannot drift again (the old test pinned the literal `4.2`; it was updated, not weakened) |
| 3 | `req.validated` still in the arch spine (line 210) | Describes `validate` writing the parsed values back |
| 4 | Ticket Notes listed row A7 (moved to batch 3); E01-REQ-91 said "same status and body" | A7 removed from the Notes; E01-REQ-91 names the urlencoded exception (row A5) |
| 5 | Lazy decoy hash | `UNKNOWN_EMAIL_HASH` constant (bcrypt, cost 10, random string, generated once, no secret) in `user_service.ts`; `verifyCredentials` does one compare, nothing is cached. The timing test is unchanged. `lectures.md` and checklist row D4 updated |
| 6 | Tautology `expect(Movie.schema).toBe(movieSchema)`; REQ-65 cited for REQ-66; `/password\|password/` regex and test name | `movie-schema.test.ts` asserts the model file exports no schema (no export name matches `schema`) and that the schema read from the model has the fields; comment cites REQ-66 and the stale `src/contracts/movie-schema.ts` path is fixed. `auth-register.test.ts` INV-8 test asserts the response has no `password`, `refresh_tokens` or bcrypt hash and does not echo the plain password |
| 7 | No test for the connection-event logs (E01-REQ-84) | New `src/tests/integration/app-connection-logs.test.ts` loads `app.ts` in `jest.isolateModules` with its own Mongoose, and checks `Connected to Database` is logged on open and a connection `error` event is logged |

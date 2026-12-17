---
title: 'Route files and Swagger registration follow the lectures'
type: refactor
ticket: '10'
created: '2026-12-17'
status: built
baseline_revision: '78418d0bb53b9ab83eec3805c94acb0899a02039'
route: full
route_source: pinned
risk: medium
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

**Traces:** E01-REQ-93, E01-REQ-94, E01-REQ-95, E01-REQ-96, E01-REQ-97, E01-REQ-98, E01-REQ-99, E01-REQ-100, E01-REQ-101, E01-REQ-102, E01-REQ-103, E01-REQ-104, E01-REQ-105, E01-REQ-106, E01-REQ-107, E01-REQ-108, E01-REQ-109, E01-REQ-110, E01-REQ-111; OKR-2, OKR-3, OKR-4; INV-2, INV-9, INV-11, INV-12

**Problem:** The route files use `*_routes.ts` names, named `Router` exports and `defineRoute`, which builds the Express route and the OpenAPI operation from one object. The lecture decks show `<resource>_route.ts`, `const router = express.Router()`, `export = router` and one `router.<verb>(path, [authenticate,] controller.method.bind(controller))` line per route (checklist rows F3, R1, R2, R6, R7, A7).

**Approach:** Apply Batch 3 of `lectures-checklist.md` section 4: rename and rewrite the route files, replace `defineRoute` with a doc-only `registerDoc` beside each route line, delete `admin_routes.ts`, keep `movie_route.ts` an empty router, write `src/routes/index.ts` without mounting it. No HTTP change.

## Boundaries & Constraints

**Always:** INV-2 (every protected route keeps `authenticate`; a test compares the OpenAPI security of each operation with the route line). INV-9 (`validate` stays after `authenticate` and before `authorize` and the handler). INV-11 (docs-parity and examples tests stay green; the OpenAPI document is byte-for-byte the same). INV-12 (tests use the local MongoDB at `MONGO_URI`). Keep every existing assertion about HTTP behavior; tests change only where they used `defineRoute` or the old route file names. Record every deviation from the checklist in `lectures.md` and in Implementation Notes.

**Never:** Change an HTTP path (`/api/v1` and the absolute paths stay), method, status, body, error shape or `req.user` shape. Mount `src/routes/index.ts` (it changes `GET /`) or start the API batch (`/auth`, `/reviews` mounts and relative `/:id` paths, `sendError`, `{ status: 'fail' }`, header refresh, plain-array lists, `request.rest`) or Batch 4 (test restructure). Skip, disable or weaken a test; only tests of the deleted `defineRoute` are replaced by tests of `registerDoc` and of the route lines. Commit AI attribution lines.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-93, E01-REQ-105, E01-REQ-106 | Route files | read `src/routes/` | `auth_route.ts`, `docs_route.ts`, `health_route.ts`, `index.ts`, `movie_route.ts`, `review_route.ts`, `user_route.ts`; no `admin_routes.ts`; `movie_route.ts` is an empty router | unit test fails |
| E01-REQ-94, E01-REQ-95, E01-REQ-96 | Route file form | read each route file and `app.ts` | `express.Router()` and `export = router`; no named router export; `app.ts` imports `authRoute`, `reviewRoute`, `userRoute`, `movieRoute`, `healthRoute`, `docsRoute` | unit test fails |
| E01-REQ-97, E01-REQ-98, INV-2, INV-9 | Check order | admin-style route with a user token and a bad id; no token | 401 without a token, then 400 for a bad id, then 403 for a non-admin, then the handler | n/a |
| E01-REQ-99, E01-REQ-100, E01-REQ-101 | `registerDoc` | call it for a public, user and admin operation | the operation is in `openApiRegistry` with `{id}` paths, examples, standard 400, 401, 403; a body response with no example throws; `patch` is not a method; no router argument | throws on a missing example |
| E01-REQ-102, E01-REQ-103, E01-REQ-104, INV-11 | Route and doc agree | walk every route file's router and the registry | each route has an operation and the reverse; security present exactly when the route holds `authenticate`; no `defineRoute` in `src/` | unit test fails |
| E01-REQ-107, E01-REQ-108 | Index router | mount `index.ts` on a test app; request `/` on the real app | 200 `Movie Reviews API` on the test app; the real app answers 404 | n/a |
| E01-REQ-109, E01-REQ-110 | Same HTTP | `npm test` | every API test of stories 1.1 to 1.9 passes with the same assertions; `/api-docs.json` lists the same operations | n/a |
| E01-REQ-111 | Docs | read README, `lectures.md`, pair contract, arch spine | `_route.ts` names, `registerDoc`, `export = router`, no `defineRoute` | docs test fails |

</frozen-after-approval>

## Code Map

- `src/common/define_route.ts` -- deleted. Its doc half (`standardResponses`, `toOpenApiResponses`, `registerPath` call, types `AuthMode`, `RouteResponse`) moves to new `src/common/register_doc.ts` as `registerDoc(options)`; no router, no handler, no generics; `HttpMethod` loses `patch`. `common/index.ts` exports `registerDoc` and its types instead of `defineRoute`.
- `src/routes/{auth,reviews,users,health,docs,movies,admin}_routes.ts` -- renamed with `git mv` to `{auth,review,user,health,docs,movie}_route.ts`; `admin_routes.ts` deleted. Each is `import express from 'express'; const router = express.Router(); ... export = router;`. Route lines keep today's absolute paths; the middleware order is `authenticate`, `validate({...})`, `authorize('admin')`, then `controller.method.bind(controller)` or `auth.<fn>`. `registerDoc({...})` follows each line with the same schema constants. `docs_route.ts` keeps its content (not documented).
- `src/routes/index.ts` -- new: `GET /` sends `Movie Reviews API`; not imported by `app.ts`.
- `src/app.ts` -- imports `authRoute`, `reviewRoute`, `userRoute`, `movieRoute`, `healthRoute`, `docsRoute` (no `indexRouter` import: an unused import fails lint, and mounting is the API batch); mounts unchanged.
- `src/docs/route-parity.ts` -- comment names `registerDoc` instead of `defineRoute`; the check is unchanged.
- Tests: `unit/define-route.test.ts` -> `unit/register-doc.test.ts` (doc half) and `unit/route-middleware.test.ts` (validate and order, on explicit route lines); `unit/route-files.test.ts` new (walk routers vs registry, `authenticate` parity, index router); `unit/structure.test.ts` (file names, forms, no `defineRoute`); `api/auth-middleware.test.ts` (auth modes on explicit lines); `api/docs-fresh.test.ts`, `api/docs-parity-drift.test.ts`, `api/app.test.ts` (movie router, `GET /` is 404, no `adminRouter`); `unit/{layering,docs-layering,readme-map,route-docs,reviews-route-docs,contracts}.test.ts` (names and imports).
- Docs: README (routes, common, layering paragraph, pair split), `lectures.md`, pair contract (3.4, 3.5 mounting, files owned, new version), arch spine (AD-11, layer table, diagram), checklist rows A7, R1, R2, R6, R7, F3, D3, epic, ticket notes.
- Do not change: controllers, services, schemas, `validate.ts`, `auth_middleware.ts`, `openapi_registry.ts`, the OpenAPI document builder.

## Tasks & Acceptance

**Execution:**
- [x] `src/tests/unit/structure.test.ts`, `src/tests/unit/route-files.test.ts` -- tests of file names, forms, no `defineRoute`, route/doc agreement, index router -- tests first, must fail
- [x] `src/common/register_doc.ts`, `src/common/index.ts`, delete `define_route.ts` -- doc-only registration -- E01-REQ-99 to E01-REQ-101, E01-REQ-104
- [x] `src/routes/*` -- rename, rewrite as direct route lines, delete `admin_routes.ts`, add `index.ts` -- E01-REQ-93 to E01-REQ-98, E01-REQ-102, E01-REQ-103, E01-REQ-105 to E01-REQ-108
- [x] `src/app.ts` -- import names -- E01-REQ-96
- [x] `src/tests/**` -- port `defineRoute` tests and route file imports; keep every assertion -- E01-REQ-109, E01-REQ-110
- [x] README, `lectures.md`, pair contract, arch spine, checklist, epic, ticket -- docs agree -- E01-REQ-111

**Acceptance Criteria:**
- E01-REQ-104: The repository shall contain neither `defineRoute` nor `src/common/define_route.ts`.
- E01-REQ-109: WHEN `npm test` runs, every API test of stories 1.1 to 1.9 shall pass with the same assertions.
- E01-REQ-110: The OpenAPI document shall list the same operations, with the same schemas and examples, as before the change.
- INV-12: `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0.

## Implementation Notes

Decisions made without the user (the run was non-interactive, no subagents; implemented directly):

- The new tests (`structure.test.ts` additions, `route-files.test.ts`, `register-doc.test.ts`, `route-middleware.test.ts`) were committed first; the suite was red until the code followed.
- `app.ts` does not import `routes/index.ts` or call it `indexRouter`. The checklist lists that import, but an unused import fails `npm run lint`, and mounting the router changes `GET /` (the API batch). `route-files.test.ts` mounts the router on its own app, and `app.test.ts` pins that the real app still answers 404 at `/`. Recorded in `lectures.md` ("Kept deviations (story 1.10)") and the checklist.
- Route paths stay absolute and are mounted at `/api/v1`; the lectures' relative paths are row R3 (API batch).
- Each route line keeps the order `authenticate`, `validate(...)`, `authorize(...)`, handler (pair contract 3.1). `validate` is the zod validation the brief asks for, so it stays in the route line.
- `registerDoc` has no generic parameters and no handler: they existed only to type the handler's request. `RouteRequest` and `RouteOptions` are gone; `common/index.ts` exports `registerDoc`, `DocOptions`, `HttpMethod`, `AuthMode`, `RouteResponse` and, new, `validate` (Half B writes route lines now, so it needs it).
- The OpenAPI document is identical to the one built before the change (dumped with `ts-node` before and after, and compared from the running server): same operations, order, schemas and examples.
- Tests of `defineRoute` were replaced, not dropped: its documentation cases moved to `register-doc.test.ts` (the Express-path conversion case went with the conversion), its validation and check-order cases to `route-middleware.test.ts` on explicit route lines, its auth-mode cases to `auth-middleware.test.ts`. The "mounts adminRouter" case in `app.test.ts` went with `admin_routes.ts`. New: `route-files.test.ts` compares every route line with the registry (both directions) and the bearer security with `authenticate`.
- The README, `lectures.md`, the pair contract (4.4; Half B adds its admin lines at the end of `user_route.ts` through a PR Half A approves), the arch spine (AD-11, layer table, scaffold, test rule, plus the stale `mongodb-memory-server` and `movies_controller.ts` lines the batch 2 review named), the checklist rows (F2 partly, F3, A7, R1, R2, R6, R7 done; D3 partly) and the epic were updated.
- Also from the batch 2 review: the epic's E01-REQ-91 wording, the arch spine lines, the story 1.9 plan counts (59 suites, 749 tests) and a test for row M9 next to the services test in `structure.test.ts`.
- Checks (local MongoDB running): `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0; 61 suites, 786 tests (was 59 and 749); line coverage 98.34% (was 98.30%). `node dist/src/server.js` starts, answers `/health`, serves an unchanged `/api-docs.json`, and still answers 404 at `/`.

## Plan Change Log

## Review Triage Log

No review subagent was available (the run forbids subagents), so the quick lens was a self-review of the diff against the plan. Verdicts: 0 high, 0 medium, 2 low, 0 false.

| Verdict | Route | Evidence |
|---|---|---|
| low | rejected | A route line and its `registerDoc` call repeat the path and the schemas, so they can drift. The docs-parity test (paths and methods) and `route-files.test.ts` (route set both ways and bearer security against `authenticate`) fail on drift; a stricter check of schemas would need a second registry and is not worth it. Superseded: Improvement round 1 adds the `authorize('admin')` and `validate` schema identity checks without a second registry. |
| low | rejected | `routes/index.ts` is not covered by the real app. It is covered by `route-files.test.ts` on a test app, and `app.test.ts` pins that the real app does not mount it yet. |

## Design Notes

- `registerDoc` keeps the OpenAPI-style `{id}` path; the route line has the Express `:id` path next to it. Both lines share one schema constant per request part, so they cannot disagree on validation; the unit test compares the auth part and the route set.
- `validate` and `authorize` are not part of the doc call, so the check order is read from the route line (token, input, role), as on the slides.
- Checklist wins over the ticket wording where they differ. The order in a route file follows the checklist snippet: `import express`, `const router`, then the other imports.

## Verification

**Commands:**
- `npx jest src/tests/unit/structure.test.ts src/tests/unit/route-files.test.ts` -- expected: fails before the change, passes after
- `npm run lint && npm run typecheck && npx tsc && npx prettier --check . && npm test` -- expected: exit 0
- `diff` of `GET /api-docs.json` before and after (saved from `main`) -- expected: identical
- `uv run _bmad/method/scripts/tickets.py --project-root . trace` -- expected: clean

## Improvement round 1

| # | Finding | Severity | Fix |
|---|---------|----------|-----|
| 1a | Pair contract claimed the route-files test catches any disagreement ("so docs cannot drift"); it compared only the route set and bearer security vs `authenticate` | Blocking | `route-files.test.ts` now loads the route files with `registerDoc`, `validate` and `authorize` wrapped (pass-through `jest.mock`, no production change) and compares each route line with its doc call through `disagreements()` in `src/tests/helpers/route_agreement.ts`. It fails when the doc says `auth: 'admin'` but the line has no `authorize('admin')` (and the reverse), and when a schema object passed to `validate(...)` is not the same object given to `registerDoc` for that part (identity check; feasible, no heavy machinery). No route uses `authorize` yet, so a second block feeds `disagreements()` synthetic lines and docs and pins each failure message (both directions of auth, admin, schema identity and one-sided schemas). Checked by temporarily changing `DELETE /reviews/{id}` to `auth: 'admin'` and a copied params schema: the test failed with the expected messages; reverted. |
| 1b | The wording promised more than the test checks | Blocking | Pair contract 3.4 and the 4.4 note, README (routes paragraph) and `lectures.md` (Swagger registration row) now list exactly what is compared (route set both ways, bearer security vs `authenticate`, `auth: 'admin'` vs `authorize('admin')`, `validate` schema identity) and say it does not compare summaries, tags, responses or examples. The story's Verification row for E01-REQ-102 and E01-REQ-103 matches. The frozen Intent block of this plan is left unchanged. |
| 2 | `movieRoute` missing from the `routers` list | Non-blocking | Added; it has no lines now, so Half B's first movie line is covered by every walk (set parity, security, doc agreement). |
| 3a | Contract said `registerDoc` was "in the contract PR" | Non-blocking | Reworded: added by story 1.10, not by the contract PR. |
| 3b | E01-REQ-104 said "the project" but the test covers `src/` outside tests | Non-blocking | Story and epic now say "The files under `src/`, outside the tests, shall contain neither `defineRoute` nor a `src/common/define_route.ts` file." The frozen Acceptance Criteria line in this plan keeps the old text (frozen; the story file is the requirement of record). |

Checks after the round: `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0; 61 suites, 799 tests (was 786); line coverage 98.36%.

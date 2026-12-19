---
title: 'Tests follow the lecture layout and style'
type: refactor
ticket: '12'
created: '2026-12-19'
status: built
baseline_revision: '74403ddbb06c5f9e09e017f92ff00581d335df3e'
route: full
route_source: pinned
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-156, E01-REQ-157, E01-REQ-158, E01-REQ-159, E01-REQ-160, E01-REQ-161, E01-REQ-162, E01-REQ-163, E01-REQ-164, E01-REQ-165, E01-REQ-166, E01-REQ-167, E01-REQ-168, E01-REQ-169, E01-REQ-170, E01-REQ-171; OKR-2, OKR-4; INV-12

**Problem:** The tests do not follow the lecture decks' layout and style: an `api/` folder of kebab-case files, a `helpers/` module (`setupTestDb`, `api`, `createUser`, `loginAs`, `insertMovie`), `it(`, `res.status`, a database clean before every test and a user minted by a factory (checklist rows X3 to X12, F8, F9).

**Approach:** Apply "Batch 4" of `lectures-checklist.md`: flat `src/tests/<resource>.test.ts` API files in the 02 A and 02 B form (inline `beforeAll` and `afterAll`, register and login in setup, `JWT <token>`, chained tests), snake_case unit and integration files, no helper module, and the docs that name the files. Behavior coverage and line coverage do not drop.

## Boundaries & Constraints

**Always:** INV-12 (tests use the local MongoDB at `MONGO_URI`). Every behavior tested before is tested after (the inventory below maps each old test to its new file). Line coverage of the production code is not lower than on `main` (all of `src/` was 99.56 percent with the helpers counted).

**Never:** Change the HTTP API or production code (one comment in `register_doc.ts` and one in `swagger-theme.ts` name renamed test files). Skip, disable or weaken a test. Add a helper module. Commit AI attribution lines.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-156, E01-REQ-157, E01-REQ-158, E01-REQ-159 | Layout | list `src/tests` | flat `auth`, `review`, `user`, `docs`, `app`, `health` files; snake_case unit and integration files; no `api/`, no `helpers/` | the layout test fails |
| E01-REQ-160, E01-REQ-161, E01-REQ-162, E01-REQ-163, E01-REQ-164 | Style | read the files | inline hooks, `test(`, `res.statusCode`, no clean in API files, register and login in setup | the layout test fails |
| E01-REQ-165, E01-REQ-166, E01-REQ-167 | Auth flow | `GET /`, tampered token, 3 second token, refresh and reuse, logout, login without a password | 200, not 200, 403, 200 then 400, 200, 400 `Password is required.` | n/a |
| E01-REQ-168, E01-REQ-169, E01-REQ-170, E01-REQ-171 | Scripts, coverage, docs | `npm run test_auth`, `npm test`, read the docs | the file runs; all suites pass; coverage not lower; docs name the files | n/a |

</frozen-after-approval>

## Code Map

- `src/tests/auth.test.ts`, `review.test.ts`, `user.test.ts` -- chained resource tests in the lecture skeleton, plus the edge cases of the old `api/auth-*`, `reviews-*`, `users-me*` files.
- `src/tests/docs.test.ts`, `app.test.ts`, `health.test.ts` -- Swagger, app promise and `/health`; the drift cases of `docs` run last because they register on the shared registry.
- `src/tests/integration/auth_middleware.test.ts` -- the old `api/auth-middleware` test (it builds its own Express app).
- `src/tests/unit/*`, `src/tests/integration/*` -- renamed to snake_case; `setupTestDb()` replaced by the hooks in each file; `it` is `test`; helpers inlined where used (`fakeRatings`, `addUser`, `addMovie`, `storedTotals`, `withContext`, `storedTokens`, `disagreements`).
- `src/tests/unit/test_layout.test.ts` -- pins the layout and style (E01-REQ-156 to E01-REQ-168).
- `README.md`, `lectures.md`, checklist, pair contract 5.1, arch spine, `deferred-work.md`, ticket, epic -- docs.

## Tasks & Acceptance

**Execution:**
- [x] `src/tests/unit/*`, `src/tests/integration/*` -- rename, inline hooks, `test(`, fixtures in the file -- E01-REQ-158, E01-REQ-160, E01-REQ-161, E01-REQ-162
- [x] `src/tests/auth.test.ts`, `user.test.ts`, `review.test.ts` -- chained flows and edge cases -- E01-REQ-163, E01-REQ-164, E01-REQ-165, E01-REQ-166, E01-REQ-167
- [x] `src/tests/docs.test.ts`, `app.test.ts`, `health.test.ts`, delete `api/` and `helpers/` -- E01-REQ-156, E01-REQ-157, E01-REQ-159
- [x] `src/tests/unit/test_layout.test.ts`, `docs_parity.test.ts` -- layout test; two tests for `listExpressRoutes` errors -- E01-REQ-169, E01-REQ-170
- [x] README, `lectures.md`, checklist, pair contract 5.1, arch spine, ticket, epic -- E01-REQ-168, E01-REQ-171

**Acceptance Criteria:**
- E01-REQ-167: WHEN a login body has no password, the API shall answer 400 with `Password is required.`.
- E01-REQ-168: WHEN `npm run test_auth` runs, it shall run `src/tests/auth.test.ts`.
- INV-12: `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0.

## Implementation Notes

- Decisions (nobody answered questions, so each is recorded here and in `lectures.md`, "Kept deviations (story 1.12)"):
  - Files beyond the four the checklist names: `app.test.ts` and `health.test.ts` (not resources) next to `auth`, `review`, `user`, `docs`. The old `api/auth-middleware` test builds its own Express app, so it is `integration/auth_middleware.test.ts`.
  - `beforeEach(loginUser)` sits in the chained `describe`, not at the top of the file: edge cases register a member with a new email (token lists must start known, and 75 tests would each add a token).
  - The integration files keep a per-test `deleteMany` in `beforeEach` (row X15 keeps the level; their tests assert exact counts). The API files have none.
  - Users in the integration files are inserted with a small function in the file (`addUser`, no lecture shows service tests); the API files register and log in.
  - Where the old API tests used `createUser({ password })` for long and multibyte passwords, the new tests register through the API with that password (it passes the rules).
  - The old 1-second access token test is replaced by the slide's 3-second one in `auth.test.ts` (checks 200, waits 3.1 s, expects 403 `jwt expired`).
  - The route-agreement helper (`disagreements`) is written inside `unit/route_files.test.ts`, its only user; E01-REQ-155 is still pinned there.
  - `docs.test.ts` order: the cases that register a ghost operation or a late operation on the shared registry run last, each noting what it leaves behind.
- Review follow-up from the API batch: a login without a password answers 400 `Password is required.` (test in `auth.test.ts`).
- Deleted: `integration/test_helpers.test.ts` (8 tests of the helpers that no longer exist). The old tests "logs in a user created by the test helper" and "GET /users/me answers 403 jwt expired once a 1 second token has expired" are covered by the register-and-login tests and the 3-second test.
- Coverage: production files have the same per-file line coverage as before; the helpers (100 percent covered) left the denominator, so the aggregate would have dropped to 99.51 with 4 uncovered lines. Two small unit tests (`listExpressRoutes` refuses an app without `listRoutes`, and a route path that is not a string) cover two of them; the aggregate is 99.75 percent.
- Counts: `expect(` calls were 1628 outside the helper tests and are above 1670 now; 817 tests in 59 suites became 843 tests in 47 suites (the layout test and the two route-parity tests are new; the 8 helper tests and 2 duplicates are gone).
- Checks: lint, typecheck, `npx tsc`, `npx prettier --check .` clean; `npm test` 47 suites, 843 tests, 99.75 percent lines (99.56 before); `npm run test_auth` runs 75 tests.

### Inventory: old test file to new file

Counts are test titles (a table of cases under one `test.each` counts once). Every title is present in the new files with the same text, except the ones named in the Implementation Notes.

| Old file | Titles | New file (titles) |
| --- | --- | --- |
| `api/app.test.ts` | 14 | `app.test.ts` (14) |
| `api/auth-login.test.ts` | 11 | `auth.test.ts` (10); not carried: 1 |
| `api/auth-logout.test.ts` | 10 | `auth.test.ts` (10) |
| `api/auth-middleware.test.ts` | 27 | `integration/auth_middleware.test.ts` (27) |
| `api/auth-refresh.test.ts` | 29 | `auth.test.ts` (28); not carried: 1 |
| `api/auth-register.test.ts` | 12 | `auth.test.ts` (12) |
| `api/docs-examples.test.ts` | 2 | `docs.test.ts` (2) |
| `api/docs-fresh.test.ts` | 1 | `docs.test.ts` (1) |
| `api/docs-parity-drift.test.ts` | 2 | `docs.test.ts` (2) |
| `api/docs-parity.test.ts` | 2 | `docs.test.ts` (2) |
| `api/docs.test.ts` | 23 | `docs.test.ts` (23) |
| `api/health.test.ts` | 3 | `health.test.ts` (3) |
| `api/reviews-create.test.ts` | 11 | `review.test.ts` (11) |
| `api/reviews-delete.test.ts` | 8 | `review.test.ts` (8) |
| `api/reviews-race.test.ts` | 1 | `review.test.ts` (1) |
| `api/reviews-read.test.ts` | 11 | `review.test.ts` (11) |
| `api/reviews-update.test.ts` | 10 | `review.test.ts` (10) |
| `api/users-me-reviews.test.ts` | 7 | `review.test.ts` (7) |
| `api/users-me.test.ts` | 11 | `user.test.ts` (11) |
| `integration/app-connection-logs.test.ts` | 2 | `integration/app_connection_logs.test.ts` (2) |
| `integration/base-controller.test.ts` | 12 | `integration/base_controller.test.ts` (12) |
| `integration/bcrypt-hash.test.ts` | 2 | `integration/bcrypt_hash.test.ts` (2) |
| `integration/mongoose-errors.test.ts` | 11 | `integration/mongoose_errors.test.ts` (11) |
| `integration/movie-ratings-stub.test.ts` | 8 | `integration/movie_ratings_stub.test.ts` (8) |
| `integration/movie-schema.test.ts` | 6 | `integration/movie_schema.test.ts` (6) |
| `integration/ratings-consistency.test.ts` | 6 | `integration/ratings_consistency.test.ts` (6) |
| `integration/refresh-token-store.test.ts` | 19 | `integration/refresh_token_store.test.ts` (19) |
| `integration/register-ports.test.ts` | 3 | `integration/register_ports.test.ts` (3) |
| `integration/review-cascade.test.ts` | 12 | `integration/review_cascade.test.ts` (12) |
| `integration/review-service.test.ts` | 16 | `integration/review_service.test.ts` (16) |
| `integration/reviews-controller.test.ts` | 28 | `integration/review_controller.test.ts` (28) |
| `integration/reviews-model.test.ts` | 13 | `integration/review_model.test.ts` (13) |
| `integration/test-helpers.test.ts` | 8 | ; not carried: 8 |
| `integration/user-admin.test.ts` | 10 | `integration/user_admin.test.ts` (10) |
| `integration/user-model.test.ts` | 16 | `integration/user_model.test.ts` (16) |
| `integration/user-service.test.ts` | 11 | `integration/user_service.test.ts` (11) |
| `unit/auth-controller.test.ts` | 19 | `unit/auth_controller.test.ts` (19) |
| `unit/auth-schemas.test.ts` | 13 | `unit/auth_schemas.test.ts` (13) |
| `unit/contract-docs.test.ts` | 10 | `unit/contract_docs.test.ts` (9); not carried: 1 |
| `unit/contracts.test.ts` | 8 | `unit/contracts.test.ts` (8) |
| `unit/docs-examples.test.ts` | 9 | `unit/docs_examples.test.ts` (9) |
| `unit/docs-layering.test.ts` | 2 | `unit/docs_layering.test.ts` (2) |
| `unit/docs-parity.test.ts` | 14 | `unit/docs_parity.test.ts` (14) |
| `unit/errors-and-handler.test.ts` | 17 | `unit/errors_and_handler.test.ts` (17) |
| `unit/jest-setup.test.ts` | 8 | `unit/jest_setup.test.ts` (8) |
| `unit/layering.test.ts` | 16 | `unit/layering.test.ts` (16) |
| `unit/object-id.test.ts` | 3 | `unit/object_id.test.ts` (3) |
| `unit/readme-map.test.ts` | 29 | `unit/readme_map.test.ts` (29) |
| `unit/register-doc.test.ts` | 10 | `unit/register_doc.test.ts` (10) |
| `unit/request-file.test.ts` | 5 | `unit/request_file.test.ts` (5) |
| `unit/review-schemas.test.ts` | 11 | `unit/review_schemas.test.ts` (11) |
| `unit/reviews-route-docs.test.ts` | 5 | `unit/review_route_docs.test.ts` (5) |
| `unit/route-docs.test.ts` | 12 | `unit/route_docs.test.ts` (12) |
| `unit/route-files.test.ts` | 20 | `unit/route_files.test.ts` (19), `unit/layering.test.ts` (1) |
| `unit/route-middleware.test.ts` | 7 | `unit/route_middleware.test.ts` (7) |
| `unit/structure.test.ts` | 32 | `unit/structure.test.ts` (32) |
| `unit/token-service.test.ts` | 13 | `unit/token_service.test.ts` (13) |
| `unit/tooling.test.ts` | 19 | `unit/tooling.test.ts` (19) |
| `unit/users-controller.test.ts` | 2 | `unit/user_controller.test.ts` (2) |

## Plan Change Log

- No change to the frozen intent.

## Review Triage Log

Quick lens, by inspection of `git diff 74403dd`, no subagents.

| Finding | Verdict |
|---|---|
| `afterAll` does not wait for the connection to close | Kept: the slide's form (K18); `--forceExit` is in the script. |
| Docs tests register a ghost operation and a late one on the shared registry | Accepted: they run last in `docs.test.ts`; the file has its own module registry. |
| Integration files keep a per-test clean | Accepted: recorded in `lectures.md`. |
| Local `addUser` and `addMovie` are copied into several integration files | Accepted: each file is self-contained, as in the lectures; they differ by what the file needs. |

No patch findings; loop iteration 0.

## Verification

**Commands:**
- `npm run lint && npm run typecheck && npx tsc && npx prettier --check . && npm test` -- expected: exit 0
- `npm run test_auth` -- expected: `src/tests/auth.test.ts` passes
- `uv run _bmad/method/scripts/tickets.py --project-root . trace` -- expected: clean

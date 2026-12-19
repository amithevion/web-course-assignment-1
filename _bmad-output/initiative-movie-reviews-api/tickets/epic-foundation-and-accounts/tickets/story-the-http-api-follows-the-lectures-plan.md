---
title: 'The HTTP API follows the lectures'
type: refactor
ticket: '11'
created: '2026-12-19'
status: built
baseline_revision: 'abcba7bbb96beb41ca3f9cfaeefc2897087f0841'
route: full
route_source: pinned
risk: high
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

**Traces:** E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115, E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124, E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128, E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136, E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141, E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148, E01-REQ-149, E01-REQ-150, E01-REQ-151, E01-REQ-152, E01-REQ-153, E01-REQ-154, E01-REQ-155; OKR-2, OKR-3, OKR-5; INV-2, INV-6, INV-8, INV-9, INV-11, INV-12

**Problem:** The HTTP API differs from the lecture decks: a `/api/v1` prefix, absolute paths, `/auth/refresh` with a body token, paged envelopes, DTOs, `{ error: { code, message } }` bodies, 201/401/409 statuses, `sub` claims, no `GET /`. Amit chose to match the slides fully (checklist section 3, rows H1 to H21, HB1 to HB6).

**Approach:** Apply the "Batch API" of `lectures-checklist.md` section 4: lecture mounts and relative paths, `sendError` and per-handler try/catch, the slide steps for register, login, refresh, logout and `authenticate` (kept safe by `optimisticConcurrency`), stored documents and plain arrays, `/reviews` with filters, Swagger and `request.rest` for the new API, pair contract 5.0. Existing tests move to the new API; their layout stays for Batch 4.

## Boundaries & Constraints

**Always:** INV-2 (no token is 401, a bad token 403; every protected route line holds `authenticate`). INV-6 (every error answers `{ status: 'fail', message }`). INV-8 (no `password` or `refresh_tokens` in any response). INV-9 (`validate` before the handler, so a bad request never writes). INV-11 (docs-parity and examples tests pass; the OpenAPI document matches the routes). INV-12 (tests use the local MongoDB at `MONGO_URI`). Story 1.6 guarantees: single-use refresh token, reuse clears all tokens, logout invalidates, cap of 10, two concurrent refreshes with one token cannot both succeed. Keep every existing behaviour that no checklist row removes, and its test.

**Never:** Skip, disable or weaken a test; delete a test unless a checklist row removes its behaviour (the plan's Implementation Notes name the row). Do the Batch 4 test restructure (flat files, `test(`, no `beforeEach` clean, delete helpers). Build Half B's movie or admin routes (spec only). Commit AI attribution lines.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115 | Mounts and paths | `GET /`, `GET /health`, `GET /api/v1/health`, `POST /api/v1/auth/login` | 200 `Movie Reviews API`; 200; 404 `{ status: 'fail', message }`; 404 | n/a |
| E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124 | Reviews | create with `{ movie, rating, text }` and a token; list `?movie=`, `?user=`; get, put, delete; old nested paths | 201 document with `_id`, `user` from the token; arrays newest first; 404 for unknown movie; old paths 404 | 400 duplicate review, 403 not owner, 404 missing |
| E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128 | Register and login | valid body; same email again; wrong password; unknown email | 200 document without `password`; 400 `user already registered`; 400 `bad email or password` (both) | 400 for invalid input |
| E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136 | Refresh and logout | header `JWT <refreshToken>`; a rotated token again; two refreshes at once; no header; access token as refresh | 200 pair, old token replaced in place; reuse clears all and answers 400 (refresh) or 403 (logout); one concurrent request wins; failures 400 (refresh) and 403 (logout) | n/a |
| E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141 | Authenticate | no header; `JWT x.y.z`; expired token; token of a deleted user; good token | 401 `Unauthorized`; 403 jwt text; 403; 403; `req.user = { _id, role }` | n/a |
| E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148 | Errors and validation | bad JSON body; unknown route; invalid `id`; failing body | 400, 404, 400, 400 in `{ status: 'fail', message }` | n/a |
| E01-REQ-149 | Concurrency | two saves of one user from the same version | the second fails with a version error and runs again | n/a |
| E01-REQ-150, E01-REQ-151 | Swagger | `GET /api-docs.json` | server `/`; new paths; schemes `JWT` and `RefreshJWT`; refresh and logout carry `RefreshJWT` | n/a |
| E01-REQ-152, E01-REQ-153, E01-REQ-154, E01-REQ-155 | Files and docs | `request.rest`, README, pair contract, route-agreement helper | one `###` block per route; version 5.0; the admin fact reported | test fails |

</frozen-after-approval>

## Code Map

- Partial work found uncommitted in the worktree (an earlier interrupted run) was reviewed first. Kept after review: `src/common/send_error.ts` (`sendError`, `errorMessage`), `validate.ts` (writes parsed values back, `sendError`), `auth_middleware.ts` (default export `authenticate`, 401/403, `req.user = { _id, role }`, `authorize`), `error_handler.ts` and `not_found.ts` (same shape), `express.d.ts`, `token_service.ts` (`TokenInfo`, `getTokenFromRequest`, `process.env` secrets), `user_model.ts` (`password`, `refresh_tokens`, `optimisticConcurrency`), `user_service.ts` (`createUser` with the lookup, `genSalt(10)`, `new User().save()`, `pruneRefreshTokens`, `retryOnVersionError`), `auth_controller.ts` (slide steps with `findById`, `includes`, `indexOf`, `splice`, `save()`). Fixed during this batch: see Implementation Notes.
- `src/app.ts` -- mounts `indexRouter` at `/`, `/auth`, `/reviews`, `/users`, `/movies`, then `healthRoute`, `docsRoute`; `notFound`, `errorHandler`.
- `src/routes/*_route.ts` -- relative paths; `auth_route.ts` `/register`, `/login`, `/logout`, `/refreshToken`; `review_route.ts` `/`, `/:id`; `user_route.ts` `/me`; `index.ts` documents `GET /`; `registerDoc` calls updated.
- `src/controllers/base_controller.ts`, `review_controller.ts`, `user_controller.ts` -- stored documents, plain arrays, try/catch with `sendError`, `listFilter(req)`, `isOwnerOrAdmin`.
- `src/common/register_doc.ts`, `openapi_registry.ts`, `src/docs/*` -- `JWT` and `RefreshJWT` schemes, text/plain responses, `SERVER_URL = '/'`, parity without a prefix.
- `src/contracts/dto.ts`, `schemas.ts`, `src/schemas/*` -- DTOs, `Page` and `AuthResult` gone; document schemas and `{ status, message }` error schema.
- `src/tests/**` -- existing tests ported to the new API; tests of removed behaviour (paging, DTO mappers, `AppError` classes, error codes) replaced as the Implementation Notes list.
- `request.rest`, `README.md`, `lectures.md`, pair contract (5.0), arch spine, checklist (rows DONE in batch API), epic, this ticket.
- Do not change: `src/services/review_service.ts` cascades, the ports, `movie_model.ts`, the Mongo connection code.

## Tasks & Acceptance

**Execution:**
- [x] `src/common/*`, `src/services/*`, `src/models/user_model.ts`, `src/controllers/auth_controller.ts` -- auth, errors, validate (partial work, reviewed) -- E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128, E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136, E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141, E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148, E01-REQ-149
- [x] `src/controllers/*`, `src/routes/*`, `src/app.ts` -- stored documents, plain arrays, mounts and relative paths -- E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115, E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124
- [x] `src/contracts/*`, `src/schemas/*`, `src/common/register_doc.ts`, `src/docs/*` -- OpenAPI for the new API -- E01-REQ-150, E01-REQ-151
- [x] `src/tests/**` -- port existing tests; add tests for new rows; helper test for `factsOf` -- E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115, E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124, E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128, E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136, E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141, E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148, E01-REQ-149, E01-REQ-155
- [x] `request.rest`, README, `lectures.md`, pair contract 5.0, arch spine, checklist, epic -- docs -- E01-REQ-152, E01-REQ-153, E01-REQ-154

**Acceptance Criteria:**
- E01-REQ-135: WHEN two requests carry the same refresh token at once, at most one shall answer 200.
- E01-REQ-114: WHEN `GET /api/v1/health` is called, the API shall answer 404.
- INV-12: `npm run lint`, `npm run typecheck`, `npx tsc`, `npx prettier --check .` and `npm test` exit 0.

## Implementation Notes

- Partial work from the interrupted run was reviewed, the correct parts kept (see Code Map), the rest redone.
- Story 1.6 guarantees kept with the slide steps: `optimisticConcurrency: true` on the user schema and `retryOnVersionError` around the rotate and logout steps. The second of two concurrent saves fails with `VersionError`, reloads, finds the token gone and takes the reuse path (clears all tokens, 400 on refresh, 403 on logout). Documents with no `__v` get no version check; the test factory inserts `__v: 0`. Each `save()` bumps `__v`, also on login.
- `GET /api/v1/...` and the nested review paths answer 404 (no twin kept). Tests for the "root route has no /api/v1 twin" were removed with rows A6 and R11.
- `?movie=` with an unknown movie answers 404 (kept from the earlier behaviour; the slide filter alone would answer an empty array).
- `ReviewController` rule methods return `Outcome<T>`; `isOwnerOrAdmin` (boolean) replaces `assertOwnerOrAdmin`. The decoy hash for an unknown email is kept so both login failures take the same time. `EMAIL_TAKEN_MESSAGE` moved to `common/messages.ts` (layering test).
- Express `send(string)` answers text/html, `sendStatus` answers text/plain; docs and tests state which one each answer is (`textType` in `RouteResponse`).
- `src/app.ts` groups the mounts inside the connect promise, not next to the import line. The slides' `console.log` of handler names is kept in the controllers.
- Deleted tests, with the checklist row that removes the behaviour: `paging.test.ts` (C12), `user-dto.test.ts` (C11), `review-dto.test.ts` (C11), tests of `userNamesByIds`, `getUserById`, author names, `listByMovie`, `listByUser` (C11, C12), tests of the old atomic token-store functions (rotate, consume, store; U-rows), "root route has no /api/v1 twin" (A6, R11), the failing-cleanup refresh test and the role-claim test (U3, U8, replaced by new tests of the new behaviour).
- Added tests: `request-file.test.ts` (E01-REQ-152), `factsOf` for `authorize('admin')` (E01-REQ-155), refresh mode agreement, content types of the authenticate answers, optimistic concurrency and retry, catch branches of controllers.
- Docs: README, `request.rest`, `lectures.md` (kept deviations section), checklist rows "DONE in batch API", pair contract 5.0 (with the two batch 3 nits), arch spine, EXPERIENCE.md.
- Checks: lint, typecheck, `npx tsc`, prettier clean; `npm test` 59 suites, 812 tests, 99.56% lines; a runtime smoke test of `node dist/src/server.js` matched every row.

## Plan Change Log

- No change to the frozen intent. Tasks were done in the planned order; test and docs commits were split per area.

## Review Triage Log

Quick lens, by inspection of `git diff abcba7b`, no subagents.

| Finding | Verdict |
|---|---|
| Leftover `console.log` in controllers and the error handler | Kept: the slides log handler names and errors; tests run with `--silent`. |
| `?movie=` unknown movie answers 404 | Kept: unchanged behaviour, tested. |
| Documents without `__v` get no concurrency check | Accepted: only hand-inserted documents; the model default is `__v: 0`. Recorded in lectures.md. |
| `__v` bumps on every `save()` including login | Accepted: harmless; recorded in lectures.md. |
| Header scheme word not checked (any word works) | Accepted: the slide's `split(' ')[1]`; Swagger documents `JWT`. |
| `/api/v1` mentions left in tests | Intended: they assert the 404 and the absence in the docs. |

No patch findings; loop iteration 0.

## Improvement round 1

| # | Finding | Fix |
|---|---|---|
| 1 | Refresh removed the old token and appended the new one; slide 02A s41 and E01-REQ-130 replace in place | `auth_controller.ts` now does `tokens[tokens.indexOf(token)] = newRefreshToken`. The cap of 10 (row U11) no longer cuts by position: `pruneRefreshTokens` drops the tokens with the oldest `iat` (`issuedAtOf`, `jwt.decode`; unreadable tokens count as `iat` 0; same-second ties go to the earlier position). Tests: unit (in-place index), integration (`iat` cap, same-second tie, first-login device that refreshed survives an eleventh login), API (in-place order, the same survival scenario with seeded `iat`s). README, pair contract, `lectures.md`, checklist rows U8 and U11 and E01-REQ-136 follow. |
| 2 | Pair contract said a missing field on login is 400 `bad email or password` | Real behaviour: `validate` answers its own text (`Password is required.`, `Email must be a valid email address.`). Contract (login row and section 3.7 line), README and `lectures.md` corrected. |
| 3 | `request.rest` Refresh and Logout both used `{{refreshToken}}`, so Logout hit the reuse path | Login and Refresh are named requests; Refresh sends `{{login.response.body.refreshToken}}`, Logout sends `{{refresh.response.body.refreshToken}}`, `@accessToken` comes from the login response. `request-file.test.ts` asserts the chain. |
| 4 | No test that refresh prunes expired tokens | API test seeds an expired token and checks it is gone after a refresh. |
| 5 | No test that login, refresh and logout leave `updatedAt` alone | Intended (plan: `timestamps: false`); API test added. |
| 6 | Stale `409` comment in `movie_model.ts` | Comment now says what happens (duplicate-key error answered as 400). |

Decision: the `iat` tie-break is by position because `iat` has one-second resolution; in practice a tie only matters for tokens issued in the same second. The README test for the token cap was changed to the new wording, not weakened.

## Design Notes

- Slide steps over atomic pipelines: the slides read the user, edit `refresh_tokens` and call `save()`. A plain `save()` would let two requests with one token both pass `includes` and both rotate. `optimisticConcurrency: true` makes the second `save()` fail with a `VersionError`; `retryOnVersionError` reloads and runs the steps again, where the token is gone and the request is handled as reuse. This keeps the story 1.6 race tests.
- `Authorization` scheme word: `getTokenFromRequest` is the slide's `split(' ')[1]`, so any scheme word works at runtime (including `Bearer`); Swagger documents `JWT` only, the form the slides send.

## Verification

**Commands:**
- `npm run lint && npm run typecheck && npx tsc && npx prettier --check . && npm test` -- expected: exit 0
- `uv run _bmad/method/scripts/tickets.py --project-root . trace` -- expected: clean

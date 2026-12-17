---
title: 'A grader runs, tests and demos the API from one README'
type: feature
ticket: 'story-grader-reads-one-readme'
created: '2026-12-17'
status: built
baseline_revision: '82f7f5e575741e1b969e397da403dbdaaa4a3134'
route: full
route_source: pinned
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/assignment-requirements.md
  - _bmad-output/initiative-movie-reviews-api/brief-movie-reviews-api/brief-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-22, E01-REQ-23, E01-REQ-24; OKR-1

**Problem:** The README is a one-line stub, so a grader cannot find which endpoint and test covers each assignment requirement, which decision was taken on each open gap, or how to run and demo the API. Two follow-ups from the story 3.2 review are also open: `ReviewCascade` is registered only when the reviews module is imported, so code that never builds the app (seed script, isolated service tests) gets the stub silently; and `removeAllByUser` loses a rating delta when `exists()` throws.

**Approach:** Write `README.md` (run steps, requirement map, design decisions, API table, structure, pair split, demo script) with a test that checks the map; Half B rows are named and marked "Half B (partner)" and skipped by the file check. Fold in the two follow-ups: an idempotent `registerHalfAPorts()` called first in `createApp()` plus contract 3.2, and a `recalculateRating` fallback when `exists()` throws.

## Boundaries & Constraints

**Always:** Pair contract wins on names, paths and owners. The README states nothing that does not work today for Half A; Half B artifacts (`npm run seed`, `/api-docs`, movies and admin routes, `docs/catalog-admin.md`) are named as the partner's and not claimed as working. INV-5 holds after a cascade even when `exists()` fails. Only the reviews service changes rating totals (AD-6).

**Never:** Edit Half B folders (`src/modules/movies/`, `src/modules/admin/`, `src/docs/`, `scripts/`, `.github/`, `docs/`). Change behaviour or tests of earlier stories (the movie-ratings-stub test may be extended, not weakened). Check Half B files in the map test (epic Decision 2026-12-17). Add dependencies. Create a CHANGELOG or extra docs.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-22 | Map complete | README.md | One row for each of A-01..A-16, none twice, each with an endpoint or artifact and an owner | Test fails naming the missing id |
| E01-REQ-22 | Half A test files | Rows whose owner includes "Half A" | Every cited `tests/...` path exists, at least one per row | Test fails naming row and path |
| E01-REQ-22 | Partner rows | Owner "Half B (partner)" | Row present; paths not checked | — |
| E01-REQ-22 | API table | README route table | Each Half A route is registered in `openApiRegistry`; 20 rows, 10 per owner | Test fails naming the route |
| E01-REQ-23 | Decisions | README "Design decisions" | One line for permissions, creator stored, one review per movie, rating scale, cascades | Manual review |
| E01-REQ-24 | Run steps | Fresh clone | install, `.env`, test, lint, typecheck, build, run, seed (partner), demo script | Manual run |
| Follow-up 1 | Registry order | `registerHalfAPorts()` called without importing the app | `getReviewCascade()` is the real cascade; second call changes nothing | — |
| Follow-up 1 | App first | `createApp()` after a custom cascade was set | Real cascade registered at the start of `createApp()` | — |
| Follow-up 2, INV-5 | `exists` throws | `removeAllByUser`, `exists` rejects for a movie | Review deleted, movie totals rebuilt with `recalculateRating`, loop continues, returns count | A failing rebuild is rethrown after the loop |

</frozen-after-approval>

## Code Map

- `README.md` -- stub today; Half A owns it. Facts: scripts in `package.json`, keys in `.env.example`, routes in `src/modules/*/*.routes.ts` and `src/common/http/health.routes.ts`.
- `tests/unit/module-layering.test.ts` -- the layering rule the README quotes; do not change.
- `src/contracts/registry.ts`, `src/modules/reviews/index.ts` -- `setReviewCascade` runs on import of the reviews index; `getMovieRatings` is passed to the service as a getter (called per use).
- `src/modules/reviews/review.service.ts` -- `removeAllByUser` calls `movieExists()` outside the try; `recalculateRating` exists.
- `src/common/openapi/registry.ts` -- `openApiRegistry.definitions` for the README route check; see `tests/unit/route-docs.test.ts` for how tests read it.
- Pair contract section 3.5 and header (version 3.1, changelog paragraphs) -- amend to 3.2.
- `tests/integration/movie-ratings-stub.test.ts`, `review-cascade.test.ts` -- registry tests to extend.

## Tasks & Acceptance

**Execution:**
- [x] `tests/unit/reviews-service.test.ts`, `src/modules/reviews/review.service.ts` -- `exists()` failure falls back to `recalculateRating` -- Follow-up 2
- [x] `tests/integration/register-ports.test.ts`, `src/modules/register-ports.ts`, `src/modules/reviews/index.ts`, `src/app.ts` -- idempotent `registerHalfAPorts()` called first in `createApp()` -- Follow-up 1b; add a layering assertion that `register-ports.ts` imports only composition roots
- [x] `_bmad-output/.../pair-contract-movie-reviews-api.md` -- section 3.5 call-time rule, `registerHalfAPorts` and seed note, version 3.2 with changelog -- Follow-up 1a
- [x] `tests/unit/readme-map.test.ts`, `README.md` -- map test first (red on the stub), then the README -- E01-REQ-22, 23, 24

**Acceptance Criteria:**
- E01-REQ-22: WHEN the map test runs, it shall pass only if A-01..A-16 are each present once and every cited Half A test file exists.
- E01-REQ-24: WHEN a grader follows the README on a fresh clone, install, `.env`, `npm test`, `npm run dev` and the Half A demo steps shall work without Half B.
- OKR-1: WHEN the README is reviewed, each requirement shall show an endpoint or artifact and, for Half A rows, a test file.

## Implementation Notes

Built directly (no subagents), tests first. Commits: plan; `exists()` fallback; `registerHalfAPorts`; pair contract 3.2 (two commits); README with its map test.

- **Port registration moved, not duplicated.** `reviews/index.ts` no longer calls `setReviewCascade` on import; it exports `reviewCascade`, and `src/modules/register-ports.ts` registers it. `createApp()` calls `registerHalfAPorts()` first. One mechanism, so no hidden import-time effect. A test that imports only the reviews module now sees the stub until it calls `registerHalfAPorts()`; the contract says so.
- **Contract 3.2** also names `register-ports.ts` among Half A's files. Section 3.5 now says Half B registers `MovieRatings` from its module index and must read both ports at call time.
- **`removeAllByUser`:** `exists()` is now inside a try; a rejection marks the movie 'unknown' and the totals are rebuilt with `recalculateRating`; a failed rebuild is rethrown after the loop, as before.
- **README map test** checks the map (A-01..A-16 once, Half A rows cite existing files, `tests/` cited except process rows A-13 and A-15), the route table against `openApiRegistry` (20 rows, 10 per owner, registry subset of table), the five decision labels, `npm run` names against `package.json`, and relative links. Partner rows are presence-only.
- **Demo checked for real:** Part 1 curl commands were run against a server on a mongod from the test cache; responses match the README. Part 2 needs Half B and is marked so.
- **Not done:** A-15 names, IDs, repository and video links are placeholders in the README's Submission section; they are not in the repository. `npm run seed`, `/api-docs` and `docs/catalog-admin.md` are the partner's and unverified here. The README map lists `tests/api/movies*.test.ts` as the partner's expected name, from the contract's tests-owned column.

## Plan Change Log

## Review Triage Log

Quick review, inline (no subagents), pass 1 over the diff since baseline.

| Verdict | Route | Finding and evidence |
|---|---|---|
| low | patch | `exists()` wrapped with `.catch` would miss a synchronous throw from a partner implementation. Replaced by `try`/`await` in `movieState`; existing tests still pass. |
| medium | reject | Removing the import-time registration could leave a partner test that imports only `reviews/index.ts` on the stub. That is the follow-up's purpose: the contract (3.2) tells them to call `registerHalfAPorts()`, and `createApp()` does it. |
| false | reject | "`registerHalfAPorts` called twice resets a custom cascade a test set." True by design (the real cascade is Half A's port); `register-ports.test.ts` pins it. |
| low | reject | README paths for partner tests (`tests/api/movies*.test.ts`) may not match the partner's final names. Presence-only for partner rows; checked at the integration checkpoint. |
| false | reject | "Map test could pass with a missing route row." Mutation check: renaming a documented path to `/reviewz/{id}` and a cited file to `nope.test.ts` both fail the test. |

## Improvement round 1

After code review.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | blocking | README said every route's operation is registered and every demo curl works, but Half B's routers are empty (`/api-docs`, `/api/v1/movies` give 404). | Reworded: Half A's ten routes are registered, Part 1 of the demo works, Part 2 needs Half B. A-10 row says "Half A's ten today". No other claim that Half B works today remains. |
| 2 | blocking | Contract 3.5 did not say that `createApp()` (and `api()`) re-registers the real `ReviewCascade`, replacing an injected fake. | Sentence added to 3.5: a test injects after `api()` and restores `defaultReviewCascade`. |
| 3 | low | Contract said Half B registers `MovieRatings` from its `index.ts` imported by `app.ts`; an import side effect would not reach the seed script. | `registerHalfBPorts()` called by `createApp()` and the seed, mirroring `registerHalfAPorts()`; until Half B adds it, `createApp()` calls only Half A's. Contract bumped to 3.3 (changelog covers 2 and 3). README links 3.3. |
| 4 | low | `src/contracts/registry.ts` comment said each half registers from its module's `index.ts`. | Comment updated to the two register functions. |
| 5 | low | Design Notes said `reviews/index.ts` keeps its own `setReviewCascade` call. | Fixed to match the code: no call there, only the export. |
| 6 | low | README: "every GET needs no token" (wrong for `GET /users/me/reviews`); passwords "8 to 72 bytes"; tests "ignore your .env"; `docs/catalog-admin.md` in present tense. | Permissions line, "8 to 72 characters, at most 72 bytes", exact `.env` behavior (`dotenv` still loads `PORT` and `ADMIN_*`), Half B adds the doc. |
| 7 | low | Submission repository URL was a placeholder. | Set to https://github.com/amithevion/web-course-assignment-1; names, IDs and video stay placeholders. |
| 8 | low | No test for a non-async `exists()` that throws synchronously in `removeAllByUser`. | Test added (passes; `movieState` already handled it). |
| 9 | medium | `removeAllByMovie` called `exists()` after `deleteMany` unguarded: a throw left stale totals and hid the cause. | `exists()` failure is treated as "movie may exist": totals are rebuilt with `recalculateRating`, and a failed rebuild is rethrown (as in `removeAllByUser`). Three tests: async throw, sync throw, failed rebuild. |

## Improvement round 2

After the second review.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | blocking | Contract 3.5 gave no file for `registerHalfBPorts()` and did not say who edits `src/app.ts` (a Half A file); 3.4 still said `app.ts` never changes again. | 3.5 names `src/modules/movies/register-ports.ts` (Half B owns it) and says Half A adds the single `createApp()` call in the integration PR both partners approve (section 6). 3.4 now says `app.ts` changes only through PRs both partners approve. Changelog line 3.3.1. |
| 2 | medium | Nothing said `MovieRatings.setRatingTotals` on a missing movie must not throw, though cascades may rebuild totals for a movie that is already gone. | Stated in 3.5. The default in `registry.ts` already did a no-op (`updateOne` matches nothing; invalid ids return early); test added in `movie-ratings-stub.test.ts` (passes). |
| 3 | low | README token sentence omitted `GET /users/me`. | Sentence names both `GET /users/me` and `GET /users/me/reviews`. |
| 4 | low | README seed paragraph named only `registerHalfAPorts()`. | Says the seed calls `registerHalfAPorts()` and Half B's `registerHalfBPorts()`. |
| 5 | low | Clone command had `<repository-url>`. | Now https://github.com/amithevion/web-course-assignment-1. |

## Design Notes

- Map row format: `| A-xx | requirement | endpoint or artifact | owner | tests or evidence |`. Owner cell is `Half A`, `Half A + Half B (partner)` or `Half B (partner)`. Every backticked path in the last cell of a row whose owner contains `Half A` must exist; partner paths go in the endpoint cell as prose.
- `registerHalfAPorts()` lives in `src/modules/register-ports.ts`, outside any module, so it may import composition roots. `reviews/index.ts` has no registration call of its own: it only exports `reviewCascade`, so importing the module alone leaves the stub in place until `registerHalfAPorts()` runs. The function is idempotent (`setReviewCascade` with the same object) and is safe to call twice.

## Verification

**Commands:**
- `npx vitest run tests/unit/readme-map.test.ts tests/unit/reviews-service.test.ts tests/integration/register-ports.test.ts` -- expected: pass
- `npm run lint && npm run typecheck && npm test && npm run test:coverage` -- expected: exit 0

**Manual checks (if no CLI):**
- Run the README's Half A commands in order against a local MongoDB.

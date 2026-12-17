---
title: 'A grader runs, tests and demos the API from one README'
type: feature
ticket: 'story-grader-reads-one-readme'
created: '2026-12-17'
status: ready-for-dev
baseline_revision: '82f7f5e575741e1b969e397da403dbdaaa4a3134'
route: full
route_source: pinned
risk: low
review: ''
review_source: ''
lenses_ran: []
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
- [ ] `tests/unit/reviews-service.test.ts`, `src/modules/reviews/review.service.ts` -- `exists()` failure falls back to `recalculateRating` -- Follow-up 2
- [ ] `tests/integration/register-ports.test.ts`, `src/modules/register-ports.ts`, `src/modules/reviews/index.ts`, `src/app.ts` -- idempotent `registerHalfAPorts()` called first in `createApp()` -- Follow-up 1b; add a layering assertion that `register-ports.ts` imports only composition roots
- [ ] `_bmad-output/.../pair-contract-movie-reviews-api.md` -- section 3.5 call-time rule, `registerHalfAPorts` and seed note, version 3.2 with changelog -- Follow-up 1a
- [ ] `tests/unit/readme-map.test.ts`, `README.md` -- map test first (red on the stub), then the README -- E01-REQ-22, 23, 24

**Acceptance Criteria:**
- E01-REQ-22: WHEN the map test runs, it shall pass only if A-01..A-16 are each present once and every cited Half A test file exists.
- E01-REQ-24: WHEN a grader follows the README on a fresh clone, install, `.env`, `npm test`, `npm run dev` and the Half A demo steps shall work without Half B.
- OKR-1: WHEN the README is reviewed, each requirement shall show an endpoint or artifact and, for Half A rows, a test file.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- Map row format: `| A-xx | requirement | endpoint or artifact | owner | tests or evidence |`. Owner cell is `Half A`, `Half A + Half B (partner)` or `Half B (partner)`. Every backticked path in the last cell of a row whose owner contains `Half A` must exist; partner paths go in the endpoint cell as prose.
- `registerHalfAPorts()` lives in `src/modules/register-ports.ts`, outside any module, so it may import composition roots. `reviews/index.ts` keeps its own call so importing the module alone still registers; the function is the same idempotent `setReviewCascade` and is safe to call twice.

## Verification

**Commands:**
- `npx vitest run tests/unit/readme-map.test.ts tests/unit/reviews-service.test.ts tests/integration/register-ports.test.ts` -- expected: pass
- `npm run lint && npm run typecheck && npm test && npm run test:coverage` -- expected: exit 0

**Manual checks (if no CLI):**
- Run the README's Half A commands in order against a local MongoDB.

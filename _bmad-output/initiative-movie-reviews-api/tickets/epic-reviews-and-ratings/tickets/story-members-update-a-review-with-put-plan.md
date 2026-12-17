---
title: 'Members update a review with PUT'
type: feature
ticket: 'story-members-update-a-review-with-put'
created: '2026-12-17'
status: built
baseline_revision: '1c8dd3cc463c2a9f94b1da5f964e91e706d94fcd'
route: full
route_source: pinned
risk: low
review: quick
review_source: pinned
lenses_ran: [quick-inline]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E03-REQ-20, E03-REQ-21, OKR-5, INV-3, INV-5, INV-6, INV-9

**Problem:** The review update route is `PATCH /reviews/{id}`, but the course lectures map Update to PUT, and the project must follow the lectures.

**Approach:** Change the route's method to `put` (same controller, schema and rating math), let PATCH fall through to the existing 404 handler, and move tests, Swagger, README, EXPERIENCE.md and the pair contract (both halves) from PATCH to PUT.

## Boundaries & Constraints

**Always:** INV-3 (owner or admin, 404 before 403), INV-5 (totals equal a recount, also when PUT races DELETE), INV-6 (error shape), INV-9 (400 before any write; body accepts `rating`, `text` or both; empty body 400). The OpenAPI document lists `PUT /reviews/{id}` with examples and no PATCH. The pair contract moves to 4.0.1, not 4.1.

**Never:** Touch auth, users, config or token code (story 1.6). Change Half B's source files (its routers stay empty); only the contract and docs say Half B uses PUT. Add a PATCH alias. Edit history or changelog lines, or earlier stories' plans.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-20 | Author updates | PUT `{rating:5}` | 200 ReviewDto, movie totals updated | No error expected |
| E03-REQ-20 | Text only, or admin | PUT `{text}`; admin PUT | 200; `updatedAt` moves | No error expected |
| E03-REQ-21 | Old verb | PATCH `/reviews/{id}` | 404 ErrorResponse | NotFoundError |
| INV-2, OKR-5 | No token | PUT without or with bad token | 401 | UnauthorizedError |
| INV-3, OKR-5 | Other member | PUT by non-author | 403, nothing changes | ForbiddenError |
| INV-9, OKR-5 | Bad input | PUT `{}`, rating 0/6/2.5, blank text, id `abc` | 400 before any write | ValidationError |
| INV-3 | Unknown id | PUT on a missing id | 404 | NotFoundError |
| INV-5 | Race | PUT and DELETE together, 20 rounds | PUT 200 or 404, DELETE 204, totals equal a recount | No 5xx |

</frozen-after-approval>

## Code Map

- `src/routes/reviews_routes.ts` -- the one `defineRoute` with `method: 'patch'` becomes `'put'`; summary stays "Update a review (author or admin)"; description keeps "Send rating, text or both". Examples stay.
- `src/controllers/reviews_controller.ts` -- `update`/`updateReview` stay as they are; only the comment saying "patch" (line ~193) becomes "the input".
- `src/schemas/review_schemas.ts` -- `updateReviewBodySchema` stays (subset body, empty is 400).
- `src/common/define_route.ts` -- `HttpMethod` already includes `put`; leave `patch` in the union (generic helper, not a route).
- `src/middleware/not_found.ts` -- unmatched method and path already give the 404 ErrorResponse; this is how PATCH gets its 404.
- `src/docs/document-shape.ts` -- `HTTP_METHODS` list is generic; leave it.
- Tests that say patch: `src/tests/api/reviews-update.test.ts`, `reviews-race.test.ts`, `docs-parity.test.ts` (express route list), `docs.test.ts` (method-color check), `src/tests/integration/ratings-consistency.test.ts`, `src/tests/unit/reviews-route-docs.test.ts`, `readme-map.test.ts` (route-row regex). `unit/docs-parity.test.ts` uses patch only as generic sample data; keep except where it names review/movie routes as current behavior.
- `README.md` -- API overview table (rows for reviews, movies, users role), A-02, A-03, A-06 rows, demo script steps 20-22. The table's counts do not change.
- `_bmad-output/.../ux-system-movie-reviews-api/EXPERIENCE.md`, `DESIGN.md`, `ux-system-movie-reviews-api.md`; `arch-spine-movie-reviews-api.md` (Updates row, route inventory); pair contract (frontmatter version, changelog, section 1 routes row).

## Tasks & Acceptance

**Execution:**
- [x] `src/tests/api/reviews-update.test.ts`, `reviews-race.test.ts`, `ratings-consistency.test.ts` -- switch to PUT; add the PATCH-gives-404 test -- E03-REQ-20, E03-REQ-21 (red first)
- [x] `src/tests/unit/reviews-route-docs.test.ts`, `api/docs-parity.test.ts`, `api/docs.test.ts` -- expect `put`, no `patch` operation -- INV-11 (red first)
- [x] `src/routes/reviews_routes.ts`, `src/controllers/reviews_controller.ts` -- method to `put`, comment fix -- turns the tests green
- [x] `src/tests/unit/readme-map.test.ts`, `README.md` -- route table, A-rows, demo script use PUT -- grader docs
- [x] `EXPERIENCE.md`, `DESIGN.md`, `ux-system-movie-reviews-api.md`, arch spine -- PATCH to PUT where they describe current behavior
- [x] pair contract -- PATCH to PUT for both halves, version 4.0.1 and changelog line

**Acceptance Criteria:**
- E03-REQ-20: WHEN the author or an admin sends `PUT /reviews/{id}` with `rating`, `text` or both, the API shall return 200 with the ReviewDto and keep movie totals equal to a recount.
- E03-REQ-21: IF a client sends `PATCH /reviews/{id}`, THEN the API shall return 404 in the ErrorResponse shape.
- INV-11: The OpenAPI document shall list `PUT /reviews/{id}` with examples and no PATCH operation anywhere.
- OKR-5: The PUT route shall have API tests for 401, 403 and 400.
- Docs: WHEN the repository is searched for `PATCH` in src, tests, README and current-behavior docs, only history lines, changelog lines and generic helper code shall remain.

## Implementation Notes

- Run non-interactively with no subagents: implemented directly, and the Quick lens was run inline by the implementer (a read of the full diff against the plan), not by a context-free subagent.
- Tests changed first and were red (20 failures) before `reviews_routes.ts` switched to `put`. PATCH gets the existing `notFound` 404 (`Route not found: PATCH ...`); no alias or new code.
- Added tests: PATCH gives 404 (E03-REQ-21); OpenAPI lists `PUT /reviews/{id}` with an example and no `patch` operation anywhere; README table has PUT rows only and no PATCH word; README names pair contract 4.0.1.
- Swagger colour check now also forbids `opblock-put` restyling. `DESIGN.md` says PUT orange (Swagger default) instead of PATCH teal.
- Pair contract is 4.0.1 (frontmatter and changelog). The story 1.6 branch uses 4.1, so the two will conflict on the frontmatter `version` line and the changelog block when merged; keep both entries, newest first.
- Left as is: `HttpMethod` and `HTTP_METHODS` in generic helpers keep `patch`; brainstorm files, earlier story files and plans (history); the epic's E03-REQ-21 and decision lines.

## Plan Change Log

## Review Triage Log

Verdicts: high 0, medium 0, low 0, false 0, maybe-false 0. The inline quick pass over the diff found nothing to triage: route method, comment, tests, README and docs agree, and the route-docs, docs-parity and readme-map tests cover the contract.

## Design Notes

No new code structure. PUT here keeps the earlier partial-body behavior (body accepts either field or both), as the story requires; it is not a full replacement. Decisions: lecture says Update = PUT, so Swagger's default PUT colour (orange) replaces PATCH (teal) in DESIGN.md; the `docs.test.ts` method-colour check also forbids `opblock-put` styling.

## Verification

**Commands:**
- `npx jest --runInBand src/tests/api/reviews-update.test.ts src/tests/api/reviews-race.test.ts src/tests/unit/reviews-route-docs.test.ts src/tests/unit/readme-map.test.ts` -- expected: pass
- `npm run lint && npm run typecheck && npm test && npm run test:coverage && npx prettier --check .` -- expected: all exit 0
- `grep -rniE "patch" src README.md` -- expected: only generic helper and test sample lines

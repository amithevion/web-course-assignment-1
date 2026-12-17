---
title: 'Members review a movie and its rating totals follow'
type: feature
ticket: 'story-members-review-movies'
created: '2026-12-17'
status: built
baseline_revision: '8ccfc464af7a8608446999dde743926e3386829f'
route: full
route_source: pinned
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05, E03-REQ-06, E03-REQ-07, E03-REQ-08, E03-REQ-09, E03-REQ-10, E03-REQ-11, E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-17, E03-REQ-18; INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-9; OKR-5, OKR-6

**Problem:** `reviewsRouter` is empty. Members cannot review movies, and nothing keeps a movie's stored rating count, sum and average in step with review changes.

**Approach:** Add the reviews module in layers (model, repository, mapper, service, controller, routes via `defineRoute`). Only the service changes ratings, through the `MovieRatings` port from the registry (default stub until the partner registers the real one). Consistency is proven by scripted and seeded random sequences.

## Boundaries & Constraints

**Always:** INV-1 (reads public), INV-2 (writes need a token), INV-3 (author or admin), INV-4 (unique `{movie,user}` index plus 409), INV-5 (totals equal what the reviews say after every change), INV-6 (error shape), INV-9 (validate before any write). Check order: token, input, movie or review exists (404), permission (403), conflict (409). Pair contract wins on paths and names. Messages follow EXPERIENCE.md voice. ESM with `.js` import suffixes.

**Never:** Build movie routes or touch `src/modules/movies/`, `src/modules/users/`, `src/contracts/`, `src/app.ts` or other shared files. No `GET /users/me/reviews` and no `ReviewCascade` implementation (story 3.2). No transactions. No review votes or histogram.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-01 | Add review | POST /movies/{id}/reviews rating 4, text, movie exists | 201 ReviewDto with `user {id,name}` | No error expected |
| E03-REQ-02 | Bad rating | rating 0, 6, 3.5, "4", missing | 400, details path `rating`; no review stored | ValidationError |
| E03-REQ-03 | Bad text | text "", "   ", 2001 chars, missing | 400, details path `text` | ValidationError |
| E03-REQ-04 | Missing movie | Unknown movie id on create and on list | 404 "Movie not found." | NotFoundError |
| INV-9 | Malformed id | movieId or review id "abc" | 400 "id must be a valid id." | ValidationError |
| E03-REQ-05, INV-4 | Second review | Same user, same movie (also concurrent) | 409 "You have already reviewed this movie."; totals unchanged | ConflictError |
| INV-1, INV-2 | Access | List and get without token; POST, PATCH, DELETE without token | 200; 401 | UnauthorizedError |
| E03-REQ-06 | List | 3 reviews on a movie; page and limit | Page of ReviewDto newest first; empty movie gives `data: []`; bad paging 400 | ValidationError |
| E03-REQ-07 | View | GET /reviews/{id}; unknown id | 200 ReviewDto; 404 "Review not found." | NotFoundError |
| E03-REQ-08 | Update | Author or admin PATCH rating and/or text | 200 ReviewDto, `updatedAt` moves | No error expected |
| E03-REQ-08 | Empty or bad patch | PATCH {}; rating 9 | 400 | ValidationError |
| E03-REQ-09 | Delete | Author or admin DELETE | 204 empty body; review gone | No error expected |
| E03-REQ-10, INV-3 | Not author | Other member PATCH or DELETE | 403 "Only the review's author or an admin can change it." / "... delete it."; unknown id gives 404 first | ForbiddenError |
| E03-REQ-11 | Totals on create | Create 4 then 2 | count 2, sum 6, average 3 | — |
| E03-REQ-12 | Totals on update | 4 changed to 5 | count 2, sum 7, average 3.5; text-only edit leaves totals | — |
| E03-REQ-13, E03-REQ-14 | Totals on delete | Delete the 2 | count 1, sum 5, average 5; last delete gives count 0, sum 0, average null | — |
| INV-5 | Recalculate | `recalculateRating(movieId)` after drift | Totals rebuilt from the reviews | — |
| E03-REQ-17, OKR-6 | Random sequence | Seeded 50 create/update/delete ops over 3 movies, 4 users | Stored totals equal count and sum computed straight from the reviews collection; seed printed on failure | — |
| E03-REQ-18, OKR-5 | Edge paths | Each protected route (POST, PATCH, DELETE) | Tests for 401, 403 (PATCH, DELETE) and 400 | — |

</frozen-after-approval>

## Code Map

- `src/modules/reviews/reviews.routes.ts` -- empty `reviewsRouter`, already mounted at `/api/v1` by `src/app.ts`; fill with `defineRoute`.
- `src/modules/auth/auth.routes.ts`, `auth.controller.ts`, `auth.schemas.ts`, `auth.service.ts` -- the pattern to copy: factory service with injected deps, controller factory, singleton wiring in the routes file, examples on every response.
- `src/modules/users/user.model.ts` -- `UserModel` (name lookup for ReviewDto); users module stays untouched.
- `src/common/index.ts` -- `defineRoute`, `idParamsSchema`, `objectIdSchema`, `pagingQuerySchema`, `parsePaging`, `toPage`, errors, `assertOwnerOrAdmin`. `defineRoute` adds 400 for inputs and 401 for non-public routes; add 403, 404, 409 explicitly with examples.
- `src/contracts/registry.ts` -- `getMovieRatings()` (default stub works on `movies`); call it at use time so the partner's registration takes effect. `src/contracts/schemas.ts` -- `ReviewDtoSchema`, `PageSchema`, `ErrorResponseSchema`. `src/contracts/dto.ts` -- `ReviewDto`, `Page`.
- `tests/helpers/` -- `setupTestDb`, `api`, `createUser`, `insertMovie`; read totals from `MovieModel`.
- `tests/integration/movie-ratings-stub.test.ts` -- style reference for totals assertions.

## Tasks & Acceptance

**Execution:**
- [x] `tests/unit/review-schemas.test.ts`, `src/modules/reviews/review.schemas.ts` -- rating and text rules, PATCH needs a key, params/query schemas -- E03-REQ-02, E03-REQ-03, INV-9
- [x] `tests/integration/reviews-repository.test.ts`, `src/modules/reviews/review.model.ts`, `review.repository.ts`, `review.mapper.ts` -- model with unique `{movie,user}` and list indexes; create (11000 to ConflictError), findById, listByMovie, update returning the previous document, delete returning the removed document, totalsByMovie, user names; DTO mapper -- INV-4, INV-5
- [x] `tests/unit/reviews-service.test.ts`, `src/modules/reviews/review.service.ts` -- create, list, get, update, remove with 404 before 403, deltas taken from the replaced or removed document, `recalculateRating` -- E03-REQ-01..14
- [x] `tests/api/reviews-*.test.ts`, `src/modules/reviews/review.controller.ts`, `reviews.routes.ts` -- five routes with examples; API tests incl. 401, 403, 400 per protected route -- E03-REQ-01..10, E03-REQ-18
- [x] `tests/integration/ratings-consistency.test.ts` -- scripted 4/2/5 sequence, concurrency, recalculate repair, seeded random 50 ops -- E03-REQ-11..14, E03-REQ-17
- [x] `tests/unit/reviews-route-docs.test.ts` -- five operations documented under the Reviews tag with examples -- INV-11

**Acceptance Criteria:**
- E03-REQ-14: WHEN the totals change, the stored `averageRating` shall equal sum divided by count, or null when count is 0.
- E03-REQ-17 (OKR-6): WHEN the seeded random sequence ends, each movie's stored count and sum shall equal values computed from the reviews collection.
- E03-REQ-18 (OKR-5): WHEN POST, PATCH or DELETE is called without a token, with a non-author token (PATCH, DELETE) or with invalid input, the API shall return 401, 403 or 400 respectively.
- INV-11: WHEN the app is built, the registry shall hold the five review operations, each with request and response examples that satisfy their schemas.

## Implementation Notes

Built directly (no subagents), tests first for each layer. Commits: plan, schemas, model/repository/mapper, service, routes with API tests, docs and consistency tests.

- **Files:** `src/modules/reviews/{review.schemas,review.model,review.repository,review.mapper,review.service,review.controller}.ts` and `reviews.routes.ts` (filled in). Outside the module only tests and `tests/helpers/{reviews,index}.ts` (`storedTotals`, `bearer`) changed. No shared source file was touched.
- **`reviewService` is exported from `src/modules/reviews/index.ts`** (the composition root, see Improvement round 1). Story 3.2 reuses it for `ReviewCascade` and "my reviews" and registers the cascade there.
- **Race-safe deltas:** the repository's `update` returns the previous document (`returnDocument: 'before'`) and `remove` the deleted one; the service builds each delta from those and from the patch, never from a re-read. Concurrent edits, deletes and creates are covered by tests.
- **One-review rule** relies on the unique `{movie,user}` index; the repository maps code 11000 to `ConflictError("You have already reviewed this movie.")`. No pre-check query, so the race cannot slip through.
- **Messages:** 404 "Movie not found." / "Review not found."; 403 "Only the review's author or an admin can change it." / "...delete it."; rating "Rating must be a whole number from 1 to 5."; text "Text must be 1 to 2000 characters."; empty PATCH "Send at least one of rating or text." (path `body`).
- **Author name** is looked up from `users` by id in the repository (name only); a missing user shows "Deleted user".
- **Not compensated:** if the rating delta fails after the review was written, the totals drift until `recalculateRating` runs (AD-7). Accepted; no transactions.
- **Random consistency test** runs three fixed seeds (20261217, 7, 424242); each failure message carries the seed and step. Totals are recomputed from the `reviews` collection by the test itself.
- **Deferred to the partner:** `GET /movies/{id}` rating summary mapping and `DELETE /movies/{id}` cascade stay with Half B; until story 3.2 the default `ReviewCascade` deletes nothing.

## Plan Change Log

## Review Triage Log

Quick review, inline (no subagents), pass 1 over the diff since baseline.

| Verdict | Route | Finding and evidence |
|---|---|---|
| medium | reject | "Rating delta can fail after the review write and leave totals stale." Real but documented trade-off of AD-7 (no transactions, `recalculateRating` repairs); compensating writes would add branches for a partner-stub path that cannot fail in tests. |
| false | reject | "PATCH delta uses a stale rating under concurrent edits." Delta comes from the document returned by `findByIdAndUpdate` (before image), proven by the concurrent-edit API test and the unit tests. |
| false | reject | "Duplicate review slips past the check under concurrency." No check-then-insert exists; the unique index decides, and the 5-parallel POST test gives one 201 and four 409. |
| low | reject | "`Deleted user` fallback is unreachable once story 3.2 cascades." Harmless guard covered by a test; removing it would make orphans crash the list. |
| false | reject | "PATCH with `{rating: undefined}` could `$set` undefined." The repository copies only defined keys, and zod already rejects empty bodies. |

## Design Notes

- Delta from the document actually changed: `update` uses `findOneAndUpdate(..., { new: false })` and `remove` uses `findOneAndDelete`, so the rating delta comes from the stored previous rating even when two requests race. A second concurrent delete finds nothing and gets 404.
- Ordering: review write first, then `applyRatingDelta`. A crash between them leaves drift that `recalculateRating` repairs (AD-7).
- ReviewDto `user` name comes from the injected `authorNames(ids)` (backed by the users module's `namesByIds`); an id it does not return shows "Deleted user" (cascade should prevent it).
- Keep the services free of Express and Mongoose types (AD-1): repository is injected.

## Verification

**Commands:**
- `npm run lint` -- expected: exit 0
- `npm run typecheck` -- expected: exit 0
- `npm test` -- expected: all pass
- `npm run test:coverage` -- expected: exit 0, line coverage printed

## Improvement round 1

Code review of the built story found two blocking defects and one non-blocking note. The branch was first rebased onto the improved `a/register-login` (composition root `src/modules/auth/index.ts`, `tests/unit/module-layering.test.ts`); no conflicts.

| Finding | Fix |
|---|---|
| Blocking: PATCH racing DELETE broke rating totals (INV-5). The update wrote, then re-read; a DELETE in between made `update` return null, the service threw 404 without applying the delta, and DELETE subtracted the new rating (rating 4, `{rating: 5}` + DELETE gave count 0, sum -1). | `ReviewRepository.update` returns null only when no review matched; when the re-read finds nothing it returns `current: null`. The service always applies the delta from `previous` once a review matched, and answers 404 only afterwards. Tests: `tests/api/reviews-race.test.ts` (PATCH and DELETE fired together, 20 rounds, stored totals must equal a recomputation from the reviews; it failed on the old code with sum -1 in every run) and a deterministic service unit test. |
| Blocking (AD-1): `reviews.routes.ts` imported the repository and `createReviewService` and built and exported the service. | New `src/modules/reviews/index.ts` composition root builds repository, service (`ratings: getMovieRatings`, `authorNames`) and controller, and exports `reviewController` and `reviewService`. Routes import only the controller; `MOVIE_NOT_FOUND`, `REVIEW_NOT_FOUND` and `DELETED_USER_NAME` moved to `review.messages.ts`. `tests/unit/module-layering.test.ts` now passes for the reviews routes (it failed before). Story 3.2 registers `ReviewCascade` in this file. |
| Blocking: the review repository imported and queried the users module's `UserModel`. | The service takes an injected `authorNames(ids): Promise<Map<string, string>>` and applies the "Deleted user" fallback; one lookup per call for all distinct authors. `ReviewRecord` no longer has `userName`; `toReviewDto(record, userName)`. `index.ts` wires it to the new `userRepository.namesByIds(ids)`, the only change to the users module (with its integration test and one line in the user-service test fake, which implements `UserRepository`). Service unit tests use a fake lookup. |
| Non-blocking: a movie deleted between the `exists()` check and the insert can leave an orphan review. | Accepted. No transactions (AD-7). Story 3.2's cascade on movie delete removes such reviews, and the "Deleted user" and 404 paths already tolerate orphans. No code change. |

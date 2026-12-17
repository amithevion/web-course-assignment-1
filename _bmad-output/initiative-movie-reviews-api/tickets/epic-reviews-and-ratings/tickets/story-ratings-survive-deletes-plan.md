---
title: 'Members list their own reviews, and partner deletes clean up reviews'
type: feature
ticket: 'story-ratings-survive-deletes'
created: '2026-12-17'
status: built
baseline_revision: '364702eb885af7d334d36c6e533e082732bf492c'
route: full
route_source: pinned
risk: medium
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

**Traces:** E03-REQ-15, E03-REQ-16, E03-REQ-19; INV-2, INV-5, INV-11; OKR-6

**Problem:** A member cannot list their own reviews, and the partner's movie delete and admin user delete have no real `ReviewCascade`: the default deletes nothing, so reviews would be orphaned and a deleted user's ratings would stay in movie totals.

**Approach:** Add `GET /users/me/reviews` and a `ReviewCascade` implementation on the existing reviews service, registered in the contract registry from the reviews composition root. Folded in from earlier reviews: login answers 401 for a password over 72 bytes, and `ALREADY_REVIEWED_MESSAGE` moves to `review.messages.ts`.

## Boundaries & Constraints

**Always:** INV-2 (the new route needs a token), INV-5 (totals equal what the reviews say after every cascade), INV-11 (the route is documented with examples). Only the reviews service changes rating totals (AD-6). No transactions (AD-7). Lists use the AD-8 envelope. Routes import only `./index.js`, `./*.schemas.js`, `./*.messages.js`, `common/`, `contracts/` (AD-1). Repositories never import another module's model. Pair contract wins on names and paths.

**Never:** Touch `src/modules/movies/`, `src/modules/admin/`, `src/contracts/`, `src/app.ts` or the users module sources. Build the partner's movie or user delete routes. Change behaviour or tests from earlier stories.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-15 | Cascade by movie | `removeAllByMovie` on a movie with 3 reviews | Returns 3; no review of that movie is left; other movies untouched | No error expected |
| E03-REQ-15 | Cascade by movie, empty or unknown | Movie without reviews; malformed id | Returns 0 | No error expected |
| E03-REQ-16 | My reviews | GET /users/me/reviews with 2 reviews on 2 movies, plus another user's review | 200 Page of 2 ReviewDto, newest first, only the caller's | No error expected |
| E03-REQ-16, INV-2 | No token / bad paging | No token; `limit=500` | 401; 400 | UnauthorizedError; ValidationError |
| E03-REQ-16 | No reviews | Member with none | 200, `data: []`, `total: 0` | No error expected |
| E03-REQ-19, OKR-6 | Cascade by user | `removeAllByUser`, user reviewed 2 movies that also have other reviews | Returns 2; both movies' count, sum and average equal a recalculation; other users' reviews stay | No error expected |
| E03-REQ-19 | Last review gone | The user was the only reviewer | Movie totals count 0, sum 0, average null | No error expected |
| E03-REQ-19, INV-5 | Orphan review | The user's review points at a movie that no longer exists | Review is deleted, counted, no failure | No error expected |
| E03-REQ-19, INV-5 | Cascade races | Other members review the same movies while `removeAllByUser` runs | Stored totals equal a recalculation | No error expected |
| Port registered | Registry | `getReviewCascade()` after `createApp()` | The reviews implementation, not `defaultReviewCascade` | — |
| INV-11 | Docs | `GET /users/me/reviews` in the registry | Operation with 200 and error examples that satisfy their schemas | — |
| Follow-up 1 | Long password login | Login with the registered password plus a suffix, or any password over 72 bytes | 401 "Email or password is incorrect." | UnauthorizedError |
| Follow-up 2 | Message constant | Duplicate review | 409 text comes from `ALREADY_REVIEWED_MESSAGE` in `review.messages.ts`, used by repository and route docs | ConflictError |

</frozen-after-approval>

## Code Map

- `src/modules/reviews/index.ts` -- composition root; exports `reviewService`, `reviewController`; add `setReviewCascade(...)` here (runs when `reviews.routes.ts` imports it from `app.ts`).
- `src/modules/reviews/review.service.ts` -- add `listByUser`, `removeAllByMovie`, `removeAllByUser`; reuse `present`, `recalculateRating`, `ratings()`.
- `src/modules/reviews/review.repository.ts` -- add `listByUser`, `removeAllByMovie` (deleteMany count), `removeOneByUser` (findOneAndDelete returns the removed record). Import the message constant from `review.messages.ts`.
- `src/modules/reviews/review.model.ts` -- replace the `{user: 1}` index with `{user: 1, createdAt: -1}` (serves my-reviews sort and cascade lookups).
- `src/modules/reviews/review.controller.ts`, `reviews.routes.ts`, `review.messages.ts` -- `listMine` handler, `GET /users/me/reviews` under tag `Users` (EXPERIENCE.md groups it with Users), message constant.
- `src/modules/auth/auth.service.ts` -- login guard for passwords over 72 bytes; `exceedsPasswordBytes` from `../users/password-rules.js` (already imported by `auth.schemas.ts`).
- `src/contracts/registry.ts` -- `setReviewCascade`, `getReviewCascade`, `defaultReviewCascade` (read only). `MovieModel`/`insertMovie`/`storedTotals` for tests.
- Tests to extend: `tests/unit/reviews-service.test.ts` (fake repository), `tests/integration/reviews-repository.test.ts`, `tests/integration/ratings-consistency.test.ts`, `tests/unit/auth-service.test.ts`, `tests/api/auth-login.test.ts`; new `tests/integration/review-cascade.test.ts`, `tests/api/users-me-reviews.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] `tests/api/auth-login.test.ts`, `tests/unit/auth-service.test.ts`, `src/modules/auth/auth.service.ts` -- 401 for passwords over 72 bytes -- follow-up 1
- [x] `tests/unit/reviews-service.test.ts`, `src/modules/reviews/review.messages.ts`, `review.repository.ts`, `reviews.routes.ts` -- move `ALREADY_REVIEWED_MESSAGE`, use it in the 409 docs; test that the module exports it -- follow-up 2
- [x] `tests/integration/reviews-repository.test.ts`, `src/modules/reviews/review.repository.ts`, `review.model.ts` -- `listByUser`, `removeAllByMovie`, `removeOneByUser` -- E03-REQ-15, 16, 19
- [x] `tests/unit/reviews-service.test.ts`, `src/modules/reviews/review.service.ts` -- `listByUser`, `removeAllByMovie`, `removeAllByUser` with per-review deltas and orphan tolerance -- E03-REQ-15, 16, 19
- [x] `tests/api/users-me-reviews.test.ts`, `src/modules/reviews/review.controller.ts`, `reviews.routes.ts` -- the route, with examples; 401 and 400 tests; docs test -- E03-REQ-16, INV-2, INV-11
- [x] `tests/integration/review-cascade.test.ts`, `src/modules/reviews/index.ts` -- registration and both cascades against the real database and default `MovieRatings`, including races -- E03-REQ-15, 19, OKR-6

**Acceptance Criteria:**
- Port registered: WHEN `createApp()` has run, `getReviewCascade()` shall return the reviews implementation.
- OKR-6: WHEN a cascade ends, each affected movie's stored count and sum shall equal values computed from the reviews collection.

## Implementation Notes

Built directly, no subagents, tests first for each layer. Commits: plan, login 72-byte fix, message constant move, repository and service, `GET /users/me/reviews`, cascade registration and tests.

- **Registration:** `src/modules/reviews/index.ts` calls `setReviewCascade(...)` on import. `app.ts` imports `reviews.routes.ts`, which imports `index.ts`, so `createApp()` is enough. No shared file was edited.
- **Route placement:** `GET /users/me/reviews` lives in `reviews.routes.ts` (the reviews module owns the data and the service; `usersRouter` would have to import the reviews service) with the tag `Users`, as EXPERIENCE.md groups it. It does not collide with `GET /users/me`.
- **Cascade by user** uses per-review deltas from the removed documents; if a delta fails the movie is rebuilt with `recalculateRating`, and the loop continues so a retry is never needed to finish deleting; a failure of both is rethrown after the loop.
- **Index:** `{user:1}` became `{user:1, createdAt:-1}` (prefix still serves cascade lookups).
- **Earlier test changed:** `tests/integration/movie-ratings-stub.test.ts` asserted that `getReviewCascade()` returns the stub. Building the app now registers the real one (the contract's "until A registers"), so it checks `defaultReviewCascade` directly; `review-cascade.test.ts` covers the registry.
- **Login:** the 72-byte guard is in `AuthService.login` (before any user lookup, same 401 message). Byte count uses `exceedsPasswordBytes`, shared with register. The users module is unchanged.
- **Not done / accepted:** `removeAllByMovie` rewrites totals as absolute values; a review created in the instant between its aggregate and write can be miscounted, but the partner deletes the movie right after (AD-7). `recalculateRating` repairs.

## Plan Change Log

## Review Triage Log

Quick review, inline (no subagents), pass 1 over the diff since baseline.

| Verdict | Route | Finding and evidence |
|---|---|---|
| medium | reject | "`removeAllByMovie` rewrites absolute totals and could lose a concurrent create's delta." Real but the window is the gap between one aggregate and one update on a movie the partner deletes next; the rewrite exists only to keep INV-5 if that delete fails, and `recalculateRating` repairs. Documented trade-off (AD-7). |
| false | reject | "`removeAllByUser` can subtract one review twice when two cascades run together." `findOneAndDelete` hands each document to exactly one caller; proven by the two-cascade race test (counts add to 4, totals exact). |
| false | reject | "Orphan review makes the cascade throw when `MovieRatings` rejects unknown ids." The delta is skipped when `exists(movieId)` is false; unit and integration orphan tests cover it. |
| low | reject | "`exists` is called once per movie, which adds one query per review." One indexed `_id` lookup per distinct movie, cached per call; a user has at most one review per movie, so the cost is linear in reviews and acceptable. |
| false | reject | "Registration at import time could be skipped when only `users.routes` is imported." `createApp()` always mounts `reviewsRouter`; the registration test builds the app. |
| low | reject | "Existing stub test no longer asserts the registry default." The premise ended with this story; the stub's behaviour is still asserted directly. |

## Design Notes

- `removeAllByUser` deletes one review at a time (`findOneAndDelete({user})`) and applies `-1, -rating` from the removed document, the same delta rule as `remove`. A bulk `deleteMany` plus recomputation would overwrite totals other members change in between; per-review deltas cannot. Unique `{movie,user}` means one delta per affected movie. A crash mid-way leaves drift that `recalculateRating` repairs (AD-7).
- Orphans (story 3.1 note: a movie deleted between `exists` and insert): the review is still deleted and counted; the delta is skipped when `exists(movieId)` is false (cached per movie in the call), so a partner `MovieRatings` that rejects unknown ids cannot break the cascade.
- `removeAllByMovie` deletes with `deleteMany`, then, if any were deleted and the movie still exists, rewrites its totals from the reviews (zero unless a racing create landed), so INV-5 holds even if the partner's movie delete fails afterwards.

## Verification

**Commands:**
- `npm run lint` -- expected: exit 0
- `npm run typecheck` -- expected: exit 0
- `npm test` -- expected: all pass
- `npm run test:coverage` -- expected: exit 0, line coverage printed

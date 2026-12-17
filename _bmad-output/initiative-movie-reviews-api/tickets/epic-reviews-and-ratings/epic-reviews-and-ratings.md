---
type: epic
title: "Reviews and ratings"
parent: initiative-movie-reviews-api
covers: [CAP-4, CAP-5]
okrs: [OKR-5, OKR-6]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-9, INV-11]
sources:
  - _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
companions:
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
refined: true
risk: high
---

# Reviews and ratings

## Description

Half A (Amit). Delivers review create, read, update and delete under a movie, the rating totals kept in step with every change through the `MovieRatings` port, the member's own review list, and the `ReviewCascade` port the partner calls when deleting movies and users. Source: PRD E03 and the pair contract.

## Outcome

Two users review a movie, its stored totals give count 2 and the right average, every edit or delete updates them, and partner deletes leave no orphan reviews.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-5 | Protected endpoints with 401, 403 and 400 API tests | 0% | 100% for 401 | 100% for 401, 403, 400 | Plus 404 and 409 everywhere | API test inventory at each epic close | E01–E04 |
| OKR-6 | Rating-summary mismatches after scripted review sequences | n/a | 0 scripted | 0 scripted plus property-style | Plus consistency script | Integration tests, every CI run | E03, E04 |

## Invariants

- **INV-1 — Public reads:** The API shall serve every `GET` request for movies, reviews and the rating summary without authentication.
- **INV-2 — Authenticated writes:** IF a create, update or delete request has no valid access token, THEN the API shall reject the request with status 401.
- **INV-3 — Owner or admin:** IF a user who is neither owner nor admin changes a movie or review, THEN the API shall reject the request with status 403.
- **INV-4 — One review per movie:** IF a user submits a second review for the same movie, THEN the API shall reject the request with status 409.
- **INV-5 — Rating consistency:** The API shall keep each movie's review count and average rating equal to the values computed from that movie's reviews after every review change.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-9 — Validate first:** IF a request body, query or path parameter fails validation, THEN the API shall reject the request with status 400 before any database write.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.

## Requirements

- **E03-REQ-01 — Add review:** WHEN an authenticated user submits a rating and text for an existing movie, the API shall create the Review and return 201.
- **E03-REQ-02 — Rating range:** IF the rating is not a whole number from 1 to 5, THEN the API shall return 400.
- **E03-REQ-03 — Text length:** IF the review text is empty after trimming or longer than 2000 characters, THEN the API shall return 400.
- **E03-REQ-04 — Missing movie:** IF the target movie does not exist, THEN the API shall return 404 for review create and review list.
- **E03-REQ-05 — Second review:** IF the user already has a review for the movie, THEN the API shall return 409.
- **E03-REQ-06 — List reviews:** WHEN a client requests a movie's reviews, the API shall return a Page of ReviewDto, newest first.
- **E03-REQ-07 — View review:** WHEN a client requests `GET /reviews/{id}`, the API shall return 200 with the ReviewDto.
- **E03-REQ-08 — Update review:** WHEN the author or an admin submits a valid partial update, the API shall apply it and return 200 with the ReviewDto.
- **E03-REQ-09 — Delete review:** WHEN the author or an admin deletes a review, the API shall remove the review and return 204.
- **E03-REQ-10 — Not author:** IF a user who is neither author nor admin updates or deletes a review, THEN the API shall return 403.
- **E03-REQ-11 — Rating on create:** WHEN a review is created, the reviews service shall add one to the movie count and the rating to its sum.
- **E03-REQ-12 — Rating on update:** WHEN a review rating changes, the reviews service shall change the movie sum by the difference.
- **E03-REQ-13 — Rating on delete:** WHEN a review is deleted, the reviews service shall subtract one from the movie count and the rating from its sum.
- **E03-REQ-14 — Stored average:** The `MovieRatings` update shall store `averageRating` as sum divided by count, or null when count is 0.
- **E03-REQ-15 — Cascade by movie:** WHEN the partner calls `ReviewCascade.removeAllByMovie`, the reviews service shall delete every review of that movie.
- **E03-REQ-16 — My reviews:** WHEN an authenticated user requests `GET /users/me/reviews`, the API shall return a Page of that user's reviews, newest first.
- **E03-REQ-17 (OKR-6) — Consistency tests:** The integration tests shall compare each movie's stored totals with a recalculation after scripted review sequences.
- **E03-REQ-18 (OKR-5) — Edge-path tests:** Each protected review route shall have API tests for 401, 403 and 400.
- **E03-REQ-19 (OKR-6) — Cascade by user:** WHEN the partner calls `ReviewCascade.removeAllByUser`, the reviews service shall delete that user's reviews and update each affected movie's totals.
- **E03-REQ-20 — PUT update:** WHEN the review author or an admin sends `PUT /reviews/{id}`, the API shall save the given fields and return 200 with the ReviewDto.
- **E03-REQ-21 — No PATCH:** IF a client sends `PATCH /reviews/{id}`, THEN the API shall return 404.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** Members review a movie and its rating totals follow | A member writes one review per movie, edits or deletes it, and the movie's stored count, sum and average follow every change through the `MovieRatings` port; anyone reads a movie's reviews. | E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05, E03-REQ-06, E03-REQ-07, E03-REQ-08, E03-REQ-09, E03-REQ-10, E03-REQ-11, E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-17, E03-REQ-18 | INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-9 | OKR-5, OKR-6 |
| **S2** Members list their own reviews, and partner deletes clean up reviews | A member lists their own reviews across movies, and the `ReviewCascade` port deletes a movie's or a user's reviews with correct totals afterwards, ready for the partner's movie delete and admin user delete. | E03-REQ-15, E03-REQ-16, E03-REQ-19 | INV-2, INV-5, INV-11 | OKR-6 |
| **S3** Members update a review with PUT | The review update route becomes `PUT /reviews/{id}` as the lectures map Update to PUT, with the same rules and rating math. | E03-REQ-20, E03-REQ-21 | INV-3, INV-5, INV-6, INV-9 | OKR-5 |

## Done when

- Review create, view, update, delete and list work with ownership and one-per-movie rules (E03-REQ-01..10, INV-3, INV-4).
- Rating-consistency integration tests report zero mismatches, including after both cascades (OKR-6 Good, INV-5).
- Both `ReviewCascade` methods are registered and tested (E03-REQ-15, E03-REQ-19).
- API tests cover 401, 403 and 400 for every protected review route (OKR-5 Good).

## Boundaries

- Non-goal: review votes, rating histogram; the MovieDto mapper and movie routes (partner, Half B).
- Touch point: `MovieRatings` port — implemented by the partner; until then the contract stub on the `movies` collection (pair contract section 5).
- Touch point: `ReviewCascade` port — implemented here, called by the partner's movie delete and admin user delete.

## References

- parent — _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md, section Capabilities
- prd — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md, section Epic map (E03)
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md, sections Invariants and decisions, Data model (ERD)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md

## Notes

- Decision: 2026-12-17 — No `prd-epic` needed: the PRD, its saved notes for this epic, the architecture spine and EXPERIENCE.md settle behavior, edge cases and measures; requirements derived here.
- Decision: 2026-12-17 — No `arch-epic` or `ux-epic`: the architecture spine fixes contracts and the ERD, and the product has no screens beyond Swagger UI (Amit approved API only).
- Decision: 2026-12-17 — Story 1 waits only on E01 story 1 (contract PR with working auth middleware), so it runs in parallel with E01 story 2 on a separate branch; the two touch different modules (users vs reviews).
- Decision: 2026-12-17 — `GET /movies/{id}` does not embed reviews; clients call `GET /movies/{movieId}/reviews` (settles architecture deferred item for E03).
- Decision: 2026-12-17 — Story 2 waits on story 1 because both change the reviews service.
- Decision: 2026-12-17 — Waits on epic 1 for auth middleware, error shape, validation, defineRoute, ports and test helpers.
- Decision: 2026-12-17 — The lectures map Update to PUT (`lectures.md`); review update moves from PATCH to PUT in S3.

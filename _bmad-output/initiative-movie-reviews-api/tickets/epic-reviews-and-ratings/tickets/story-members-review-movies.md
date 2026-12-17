---
id: 1
type: story
title: "Members review a movie and its rating totals follow"
parent: epic-reviews-and-ratings
covers: [E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05, E03-REQ-06, E03-REQ-07, E03-REQ-08, E03-REQ-09, E03-REQ-10, E03-REQ-11, E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-17, E03-REQ-18]
okrs: [OKR-5, OKR-6]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-9]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
after: ["1.1"]
refined: true
hitl: false
risk: high
---

# Members review a movie and its rating totals follow

## Description

A member writes one review per movie, edits or deletes it, and the movie's stored count, sum and average follow every change through the `MovieRatings` port; anyone reads a movie's reviews. Uses the contract stub of `MovieRatings` until the partner's movies module lands.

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
- **E03-REQ-17 (OKR-6) — Consistency tests:** The integration tests shall compare each movie's stored totals with a recalculation after scripted review sequences.
- **E03-REQ-18 (OKR-5) — Edge-path tests:** Each protected review route shall have API tests for 401, 403 and 400.
- **Recalculate helper:** The reviews service shall provide `recalculateRating(movieId)`, which rebuilds the totals from the movie's reviews through `setRatingTotals`.
- **Route docs:** WHEN this story registers a route, `defineRoute` shall add its OpenAPI operation with request and response examples.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Public reads), `INV-2` (Authenticated writes), `INV-3` (Owner or admin), `INV-4` (One review per movie), `INV-5` (Rating consistency), `INV-6` (Error shape), `INV-9` (Validate first)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-01 | POST /movies/{id}/reviews rating 4 (movie inserted with insertMovie) | 201, ReviewDto with user {id,name} | API test |
| E03-REQ-02, 03 | rating 0, 6, 3.5; text "", 2001 chars | 400 with details | API test |
| E03-REQ-04 | Unknown movie id for create and list | 404 | API test |
| INV-1, INV-2 | List and get without token; POST without token | 200; 401 | API test |
| E03-REQ-05 | Same member reviews twice | 409 "You have already reviewed this movie." | API test |
| E03-REQ-06, 07 | List 3 reviews; get one | Newest first Page; 200 ReviewDto | API test |
| E03-REQ-08..10 | PATCH/DELETE by author, admin, other, no token; PATCH {} ; id "abc" | 200,204 / 200,204 / 403 / 401; 400; 400 | API test |
| E03-REQ-11..14 | Create 4,2; update 4→5; delete 2 | Stored count/sum/average 2/6/3, 2/7/3.5, 1/5/5 | Integration test |
| E03-REQ-17 | Seeded random sequence of 50 create/update/delete ops | Stored totals equal count and sum computed by the test straight from the reviews collection (not via recalculateRating); seed printed on failure | Integration test |

Verify: Two members review a movie with 4 and 2 stars: stored totals give count 2, average 3; the first edits to 5 (average 3.5); the second deletes (count 1, average 5); a second review by the first gets 409.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-reviews-and-ratings/epic-reviews-and-ratings.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#voice-and-tone
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-5, AD-6, AD-7, AD-8, AD-15)
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html

## Notes

- Risk high: wrong rating math breaks INV-5. Extra check: the consistency test uses a fixed, printed random seed.
- Relies on the `MovieRatings` contract stub (pair contract section 5) and `insertMovie` from the contract PR; no movie module code is written and `src/contracts/` is not edited here.

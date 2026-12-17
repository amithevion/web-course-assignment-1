---
id: 2
type: story
title: "Members list their own reviews, and partner deletes clean up reviews"
parent: epic-reviews-and-ratings
covers: [E03-REQ-15, E03-REQ-16, E03-REQ-19]
okrs: [OKR-6]
invariants: [INV-2, INV-5, INV-11]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
after: [1]
refined: true
hitl: false
risk: medium
---

# Members list their own reviews, and partner deletes clean up reviews

## Description

A member lists their own reviews across movies, and the `ReviewCascade` port deletes a movie's or a user's reviews with correct totals afterwards, ready for the partner's movie delete and admin user delete.

## Requirements

- **E03-REQ-15 — Cascade by movie:** WHEN the partner calls `ReviewCascade.removeAllByMovie`, the reviews service shall delete every review of that movie.
- **E03-REQ-16 — My reviews:** WHEN an authenticated user requests `GET /users/me/reviews`, the API shall return a Page of that user's reviews, newest first.
- **E03-REQ-19 (OKR-6) — Cascade by user:** WHEN the partner calls `ReviewCascade.removeAllByUser`, the reviews service shall delete that user's reviews and update each affected movie's totals.
- **Route docs:** WHEN this story registers `GET /users/me/reviews`, `defineRoute` shall add its OpenAPI operation with a response example.
- **Port registered:** WHEN the app starts, the reviews module shall register its `ReviewCascade` implementation in the contract registry.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Authenticated writes), `INV-5` (Rating consistency), `INV-11` (Docs parity)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-15 | removeAllByMovie on a movie with 3 reviews | Returns 3; no reviews left for that movie | Integration test |
| E03-REQ-16 | GET /users/me/reviews with 2 reviews; without token; limit=500 | Page of 2, newest first; 401; 400 | API test |
| E03-REQ-19 | removeAllByUser for a user with reviews on 2 movies | Returns 2; both movies' totals equal recalculation | Integration test |
| Port registered | getReviewCascade() after createApp() | Returns the reviews implementation, not the stub | Unit test |

Verify: A user with reviews on two movies: `GET /users/me/reviews` lists both; `removeAllByUser` deletes them and both movies' totals equal a recalculation; `removeAllByMovie` leaves zero reviews for that movie.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-reviews-and-ratings/epic-reviews-and-ratings.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-7, AD-8, AD-15)
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html

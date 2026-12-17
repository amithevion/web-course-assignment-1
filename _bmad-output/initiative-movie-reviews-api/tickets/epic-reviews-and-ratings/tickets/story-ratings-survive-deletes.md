---
id: 2
type: story
title: "Deleted movies leave no reviews behind, and members list their own reviews"
parent: epic-reviews-and-ratings
covers: [E03-REQ-15, E03-REQ-16]
okrs: []
invariants: [INV-2, INV-5, INV-11]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
after: [1]
refined: true
hitl: false
risk: medium
---

# Deleted movies leave no reviews behind, and members list their own reviews

## Description

Deleting a movie removes its reviews, and a member lists their own reviews across movies.

## Requirements

- **E03-REQ-15 — Cascade on movie delete:** WHEN a movie is deleted, the movies service shall delete every review of that movie.
- **E03-REQ-16 — My reviews:** WHEN an authenticated user requests `GET /users/me/reviews`, the API shall return a Page of that user's reviews.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Authenticated writes), `INV-5` (Rating consistency), `INV-11` (Docs parity)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-15 | DELETE /movies/{id} with 3 reviews | 204; review count for that movie in DB is 0 | API + integration test |
| E03-REQ-16 | GET /users/me/reviews as a member with 2 reviews; without token | Page with 2 reviews; 401 | API test |

Verify: A movie with 3 reviews is deleted: its reviews are gone from the database and from `GET /users/me/reviews` of each author.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-reviews-and-ratings/epic-reviews-and-ratings.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-7, AD-8)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html

## Notes

- Touches movie delete (movies module) and users routes; waits on story 1 for the reviews module.

---
id: 3
type: story
title: "Members update a review with PUT"
parent: epic-reviews-and-ratings
covers: [E03-REQ-20, E03-REQ-21]
okrs: [OKR-5]
invariants: [INV-3, INV-5, INV-6, INV-9]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
after: ["1.5"]
refined: true
hitl: false
risk: low
---

# Members update a review with PUT

## Description

The review update route becomes `PUT /reviews/{id}`, as the lectures map Update to PUT, with the same ownership rules, validation and rating math as before.

## Requirements

- **E03-REQ-20 — PUT update:** WHEN the review author or an admin sends `PUT /reviews/{id}`, the API shall save the given fields and return 200 with the ReviewDto.
- **E03-REQ-21 — No PATCH:** IF a client sends `PATCH /reviews/{id}`, THEN the API shall return 404.
- **Body rules:** The PUT body shall accept `rating`, `text` or both.
- **Empty body:** IF the PUT body is empty, THEN the API shall return 400.
- **Docs:** The OpenAPI document shall list `PUT /reviews/{id}` and no PATCH operation.
- **Contract update:** The pair contract shall say Half B uses PUT for `/movies/{id}` and `/users/{id}/role`.

## Invariants & Boundaries

- Binding invariants: `INV-3`, `INV-5`, `INV-6`, `INV-9`
- Must not change: the behavior of earlier stories, except where this story's requirements change it; their tests stay green after they are updated to the new shape.
- Boundary: Half B's routers stay empty; this story updates the pair contract so Half B follows the same lecture methods.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-20 | Author PUT {rating:5} | 200, ReviewDto with rating 5; movie totals updated | API test |
| E03-REQ-21 | PATCH /reviews/{id} | 404 in the ErrorResponse shape | API test |
| Edge paths | PUT without token; other member; malformed id; empty body | 401; 403; 400; 400 | API test |
| Race | PUT and DELETE together, 20 rounds | Stored totals equal a recount | API test |

Verify: `PUT /reviews/{id}` updates a review with the same rules as the old PATCH; Swagger shows PUT.

## References

- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-reviews-and-ratings/epic-reviews-and-ratings.md, section Requirements
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Lecture 01 A maps Update to PUT; see `lectures.md`.

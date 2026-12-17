---
id: 1
type: story
title: "Members add, edit and delete movies"
parent: epic-movie-catalog-and-discovery
covers: [E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-10, E02-REQ-17]
okrs: [OKR-5]
invariants: [INV-1, INV-2, INV-3, INV-6, INV-9, INV-11]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
after: ["1.2"]
refined: true
hitl: false
risk: medium
---

# Members add, edit and delete movies

## Description

A logged-in member adds a movie, and only its creator or an admin can change or delete it; anyone can view it with its rating summary. Also provides the movie repository's atomic rating-delta method that reviews will call.

## Requirements

- **E02-REQ-01 — Add movie:** WHEN an authenticated user submits a valid movie, the API shall store it with `createdBy` set to that user and return 201.
- **E02-REQ-02 — Required fields:** IF title, releaseYear, genres or director is missing, THEN the API shall return 400 with a details entry per field.
- **E02-REQ-03 — Field limits:** IF a movie field breaks the limits in the ERD, THEN the API shall return 400 with a details entry for that field.
- **E02-REQ-04 — Genre list:** IF a genre is not in the Genre list, THEN the API shall return 400.
- **E02-REQ-05 — Duplicate movie:** IF a movie with the same title, ignoring case, and the same release year exists, THEN the API shall return 409.
- **E02-REQ-06 — View movie:** WHEN a client requests `GET /movies/{id}`, the API shall return 200 with a MovieDto that includes the rating summary.
- **E02-REQ-07 — Missing movie:** IF the requested movie does not exist, THEN the API shall return 404.
- **E02-REQ-08 — Update movie:** WHEN the creator or an admin submits a valid partial update, the API shall apply it and return 200 with the MovieDto.
- **E02-REQ-09 — Delete movie:** WHEN the creator or an admin deletes a movie, the API shall remove the movie and return 204.
- **E02-REQ-10 — Not creator:** IF a user who is neither creator nor admin updates or deletes a movie, THEN the API shall return 403.
- **E02-REQ-17 (OKR-5) — Edge-path tests:** Each protected movie route shall have API tests for 401, 403 and 400.
- **Rating delta method:** The movie repository shall provide `applyRatingDelta`, which updates ratingCount, ratingSum and averageRating in one atomic update.
- **Empty patch:** IF a movie update body has no fields, THEN the API shall return 400.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Public reads), `INV-2` (Authenticated writes), `INV-3` (Owner or admin), `INV-6` (Error shape), `INV-9` (Validate first), `INV-11` (Docs parity)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01 | POST /movies as member | 201, createdBy = member, rating {average:null,count:0} | API test |
| E02-REQ-02..04 | Missing title; releaseYear 1800; genre "Space Opera" | 400 with details per field | API test |
| E02-REQ-05 | Same title in other case + same year | 409 CONFLICT | API test |
| E02-REQ-06, 07 | GET existing id / unknown id / "abc" | 200 / 404 / 400 | API test |
| E02-REQ-08..10 | PATCH, DELETE by creator, admin, other member, no token | 200,204 / 200,204 / 403 / 401 | API test |
| Rating delta method | applyRatingDelta(+1,+4) then (+1,+2) then (-1,-4) | count 1→2→1, sum 4→6→2, average 4→3→2 | Integration test |

Verify: In Swagger UI a member adds a movie (201), views it (rating count 0, average null), edits it (200); another member gets 403 on edit; adding the same title and year again gets 409.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-movie-catalog-and-discovery/epic-movie-catalog-and-discovery.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#voice-and-tone
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-5, AD-6, AD-8)

## Notes

- Genre list (settles PRD OQ-5): Action, Adventure, Animation, Comedy, Crime, Documentary, Drama, Family, Fantasy, History, Horror, Music, Mystery, Romance, Sci-Fi, Thriller, War, Western.

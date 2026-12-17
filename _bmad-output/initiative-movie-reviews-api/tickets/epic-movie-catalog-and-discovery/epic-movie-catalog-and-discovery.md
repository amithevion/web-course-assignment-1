---
type: epic
title: "Movie catalog and discovery"
parent: initiative-movie-reviews-api
covers: [CAP-2, CAP-3]
okrs: [OKR-5]
invariants: [INV-1, INV-2, INV-3, INV-6, INV-9, INV-11]
sources:
  - _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
companions:
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
refined: true
risk: medium
---

# Movie catalog and discovery

## Description

Delivers movie create, read, update and delete with the creator stored, and the list endpoint with search, filters, sort and pagination. Source: PRD E02.

## Outcome

A logged-in user adds a movie, anyone finds it by title search and genre filter, and a non-owner gets 403 on edit.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-5 | Protected endpoints with 401, 403 and 400 API tests | 0% | 100% for 401 | 100% for 401, 403, 400 | Plus 404 and 409 everywhere | API test inventory at each epic close | E01–E04 |

## Invariants

- **INV-1 — Public reads:** The API shall serve every `GET` request for movies, reviews and the rating summary without authentication.
- **INV-2 — Authenticated writes:** IF a create, update or delete request has no valid access token, THEN the API shall reject the request with status 401.
- **INV-3 — Owner or admin:** IF a user who is neither owner nor admin changes a movie or review, THEN the API shall reject the request with status 403.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-9 — Validate first:** IF a request body, query or path parameter fails validation, THEN the API shall reject the request with status 400 before any database write.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.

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
- **E02-REQ-11 — List movies:** WHEN a client requests `GET /movies`, the API shall return a Page of MovieDto, newest first by default.
- **E02-REQ-12 — Title search:** WHERE the `q` parameter is given, the API shall return only movies whose title contains `q`, ignoring case.
- **E02-REQ-13 — Filters:** WHERE genre, yearFrom, yearTo, director, actor or minRating is given, the API shall return only movies matching every given filter.
- **E02-REQ-14 — Sort:** WHERE `sort` is title, releaseYear, rating or createdAt, optionally prefixed with a minus, the API shall order results by that key.
- **E02-REQ-15 — Paging:** WHERE page or limit is omitted, the API shall use page 1 and limit 20.
- **E02-REQ-16 — Bad query:** IF a list query parameter is invalid, including a limit above 100, THEN the API shall return 400 with details.
- **E02-REQ-17 (OKR-5) — Edge-path tests:** Each protected movie route shall have API tests for 401, 403 and 400.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** Members add, edit and delete movies | A logged-in member adds a movie, and only its creator or an admin can change or delete it; anyone can view it with its rating summary. | E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-10, E02-REQ-17 | INV-1, INV-2, INV-3, INV-6, INV-9, INV-11 | OKR-5 |
| **S2** Anyone searches, filters, sorts and pages the catalog | Anyone lists movies with title search, filters, sort keys and paging, getting the standard Page envelope. | E02-REQ-11, E02-REQ-12, E02-REQ-13, E02-REQ-14, E02-REQ-15, E02-REQ-16 | INV-1, INV-9, INV-11 |  |

## Done when

- Movie create, view, update and delete work in Swagger UI with ownership rules (E02-REQ-01..10, INV-3).
- Search, every filter, every sort key and paging pass API tests (E02-REQ-11..16).
- Every movie route appears in the docs-parity test (OKR-3, INV-11).
- API tests cover 401, 403 and 400 for every protected movie route (OKR-5 Good).

## Boundaries

- Non-goal: reviews and rating updates (E03); cascade delete of reviews is added by E03.
- Touch point: `MovieRepository.applyRatingDelta` — provided here, called only by E03 (AD-6).

## References

- parent — _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md, section Capabilities
- prd — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md, section Epic map (E02)
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md, sections Invariants and decisions, Data model (ERD)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md

## Notes

- Decision: 2026-12-17 — No `prd-epic` needed: the PRD, its saved notes for this epic, the architecture spine and EXPERIENCE.md settle behavior, edge cases and measures; requirements derived here.
- Decision: 2026-12-17 — No `arch-epic` or `ux-epic`: the architecture spine fixes contracts and the ERD, and the product has no screens beyond Swagger UI (Amit approved API only).
- Decision: 2026-12-17 — Waits on epic 1 for auth middleware, error shape, validation, defineRoute and test helpers.

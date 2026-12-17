---
id: 2
type: story
title: "Anyone searches, filters, sorts and pages the catalog"
parent: epic-movie-catalog-and-discovery
covers: [E02-REQ-11, E02-REQ-12, E02-REQ-13, E02-REQ-14, E02-REQ-15, E02-REQ-16]
okrs: []
invariants: [INV-1, INV-9, INV-11]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
after: [1]
refined: true
hitl: false
risk: low
---

# Anyone searches, filters, sorts and pages the catalog

## Description

Anyone lists movies with title search, filters, sort keys and paging, getting the standard Page envelope.

## Requirements

- **E02-REQ-11 — List movies:** WHEN a client requests `GET /movies`, the API shall return a Page of MovieDto, newest first by default.
- **E02-REQ-12 — Title search:** WHERE the `q` parameter is given, the API shall return only movies whose title contains `q`, ignoring case.
- **E02-REQ-13 — Filters:** WHERE genre, yearFrom, yearTo, director, actor or minRating is given, the API shall return only movies matching every given filter.
- **E02-REQ-14 — Sort:** WHERE `sort` is title, releaseYear, rating or createdAt, optionally prefixed with a minus, the API shall order results by that key.
- **E02-REQ-15 — Paging:** WHERE page or limit is omitted, the API shall use page 1 and limit 20.
- **E02-REQ-16 — Bad query:** IF a list query parameter is invalid, including a limit above 100, THEN the API shall return 400 with details.
- **Regex safety:** WHEN `q`, director or actor holds regex characters, the API shall match them as literal text.
- **Empty result:** WHEN no movie matches, the API shall return 200 with an empty `data` array and `total` 0.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Public reads), `INV-9` (Validate first), `INV-11` (Docs parity)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-11 | GET /movies | 200, newest first, meta page 1 limit 20 | API test |
| E02-REQ-12 | q=HAR | Only titles containing "har" in any case | API test |
| E02-REQ-13 | genre, year range, director, actor, minRating combined | Only movies matching all | API test |
| E02-REQ-14 | sort=title, -releaseYear, -rating, createdAt | Correct order each | API test |
| E02-REQ-15 | limit=500; page=99 | 400 for limit; empty data with real total | API test |
| E02-REQ-16 | genre=Nope; yearFrom=abc; sort=foo | 400 with details | API test |
| Regex safety | q=".*" | Matches only titles containing ".*" | API test |

Verify: With seeded test movies, `GET /movies?q=har&genre=Drama&sort=-rating&limit=5` returns only matching dramas, best rated first, with correct meta.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-movie-catalog-and-discovery/epic-movie-catalog-and-discovery.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#interaction-primitives
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-8, AD-13)

## Notes

- Runs in parallel with E03 story 1 once story 1 is done: it changes only the list path of the movies module.

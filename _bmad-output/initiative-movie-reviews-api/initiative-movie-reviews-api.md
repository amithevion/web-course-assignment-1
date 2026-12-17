---
type: initiative
title: "Movie fans browse, review and rate a shared catalog through a documented REST API"
okrs: [OKR-1, OKR-2, OKR-4, OKR-5, OKR-6]
sources:
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/brief-movie-reviews-api/brief-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/brainstorm-movie-reviews-api/brainstorm-movie-reviews-api.md
companions:
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
risk: medium
---

# Movie fans browse, review and rate a shared catalog through a documented REST API

## Description

The Movie Reviews REST API ships with movies, reviews, rating summaries and users with permissions, documented in Swagger and tested in three layers, ready for a grader to verify from a fresh clone. Derived from the [PRD](prd-movie-reviews-api/prd-movie-reviews-api.md).

## Outcome

A grader verifies every assignment requirement in under 15 minutes from a fresh clone, and every protected path behaves correctly at its edges.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Requirements mapped in README to endpoint and passing test | 0% | 100% to endpoint | 100% to endpoint and test | Plus Swagger example each | README table review at each epic close | E01–E04 (gate in E04) |
| OKR-2 | Commands from fresh clone to passing tests, no external services | n/a | ≤ 3 commands | `npm ci && npm test` | Plus CI green on every PR | CI on main; fresh-clone check at E04 close | E01, E04 |
| OKR-3 | Routes documented in Swagger with examples | 0% | 100% listed | 100% with schemas and examples | Plus failing test when undocumented | Docs-parity API test, every CI run | E01 (test), E02–E04 |
| OKR-4 | Line coverage of `src/` | 0% | 70% | 80% | 90% | `npm run test:coverage` in CI | E01 (tooling), E04 (gate) |
| OKR-5 | Protected endpoints with 401, 403 and 400 API tests | 0% | 100% for 401 | 100% for 401, 403, 400 | Plus 404 and 409 everywhere | API test inventory at each epic close | E01–E04 |
| OKR-6 | Rating-summary mismatches after scripted review sequences | n/a | 0 scripted | 0 scripted plus property-style | Plus consistency script | Integration tests, every CI run | E03, E04 |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Identity and access: register, login, JWT, roles, ownership checks | E01 | OKR-5 |
| CAP-2 | Catalog management: create, read, update, delete movies | Partner (Half B) | OKR-1, OKR-5 |
| CAP-3 | Discovery: search, filter, sort, paginate movies | Partner (Half B) | OKR-1 |
| CAP-4 | Reviews: create, read, update, delete reviews | E03 | OKR-1, OKR-5 |
| CAP-5 | Rating summary: maintain and show review count and average | E03 (totals), Partner (display) | OKR-1, OKR-6 |
| CAP-6 | User administration: list users, change roles, delete with cascade | Partner (Half B); E01 provides `UserAdmin`, E03 the review cascade | OKR-1, OKR-5 |
| CAP-7 | Verifiable delivery: errors, validation, Swagger, tests, CI, seed, README | E01 (skeleton, tests, README, Swagger UI), Partner (seed, CI) | OKR-2, OKR-3, OKR-4 |

## Invariants

- **INV-1 — Public reads:** The API shall serve every `GET` request for movies, reviews and the rating summary without authentication.
- **INV-2 — Authenticated writes:** IF a create, update or delete request has no valid access token, THEN the API shall reject the request with status 401.
- **INV-3 — Owner or admin:** IF a user who is neither owner nor admin changes a movie or review, THEN the API shall reject the request with status 403.
- **INV-4 — One review per movie:** IF a user submits a second review for the same movie, THEN the API shall reject the request with status 409.
- **INV-5 — Rating consistency:** The API shall keep each movie's review count and average rating equal to the values computed from that movie's reviews after every review change.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-7 — Password secrecy:** The API shall store passwords only as salted hashes.
- **INV-8 — No hash exposure:** The API shall exclude password hashes from every response.
- **INV-9 — Validate first:** IF a request body, query or path parameter fails validation, THEN the API shall reject the request with status 400 before any database write.
- **INV-10 — Self-registered role:** The API shall assign the role `user` to every self-registered account.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.
- **INV-12 — Hermetic tests:** The test suite shall run without network access to external services.

## Done when

- A fresh clone passes `npm ci && npm test` with no external services, and CI is green on main (OKR-2 Good).
- The README maps 100% of assignment requirements to an endpoint and a passing test (OKR-1 Good).
- The docs-parity test passes and every route has request and response examples (OKR-3 Good, INV-11).
- Line coverage of `src/` is at least 80% (OKR-4 Good).
- Every protected endpoint has API tests for 401, and for 403 and 400 where they apply (OKR-5 Good).
- Rating-consistency integration tests report zero mismatches (OKR-6 Good, INV-5).

## Boundaries

- Non-goal: any web or mobile frontend (decided by Amit on 2026-12-17: API only).
- Non-goal: refresh tokens, soft delete, actor or director entities, external movie import, recommendations, review votes, watchlists.
- Touch point: MongoDB — persistence only; owner: E01 (connection), each epic (its collections).
- Touch point: partner's half (Half B) — movies (E02), admin users, Swagger UI, seed and CI (E04); built by Amit's partner against the [pair contract](pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md); this backlog holds only Half A.
- Touch point: GitHub Actions — runs lint, typecheck and tests; owner: partner (Half B).

## References

- prd — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md, section Capabilities Matrix
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md

## Notes

- Decision: 2026-12-17 — Amit approved the planning set with an API-only scope; no frontend epic.
- Decision: 2026-12-17 — Epic split adopted verbatim from the PRD Epic map (E01–E04).
- Decision: 2026-12-17 — Pair assignment: Amit owns Half A of the pair contract v2; this backlog holds only E01 and E03; E02 and E04 are the partner's.
- Parked: CAP-2, CAP-3, CAP-6 — owned by the partner (Half B), outside this backlog.
- Decision: 2026-12-17 — OKR-3 back in Half A: Swagger UI and the docs-parity test moved to E01 S4 at Amit's request (pair contract 3.4).
- Open question: Which GitHub repository hosts the code and PRs (PRD OQ-2); owner Amit; needed before the first PR.

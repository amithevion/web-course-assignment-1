---
type: epic
title: "Administration and submission readiness"
parent: initiative-movie-reviews-api
covers: [CAP-5, CAP-6, CAP-7]
okrs: [OKR-1, OKR-2, OKR-4, OKR-5, OKR-6]
invariants: [INV-3, INV-5, INV-6, INV-8, INV-11, INV-12]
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

# Administration and submission readiness

## Description

Delivers admin user listing, role changes and user deletion with review cascade and rating updates, plus the seed script, README with requirement map, design decisions and demo script, and CI with a coverage gate. Source: PRD E04.

## Outcome

The admin deletes a user and every affected movie rating stays correct, and a fresh clone reaches green tests and a working Swagger demo by following the README.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Requirements mapped in README to endpoint and passing test | 0% | 100% to endpoint | 100% to endpoint and test | Plus Swagger example each | README table review at each epic close | E01–E04 (gate in E04) |
| OKR-2 | Commands from fresh clone to passing tests, no external services | n/a | ≤ 3 commands | `npm ci && npm test` | Plus CI green on every PR | CI on main; fresh-clone check at E04 close | E01, E04 |
| OKR-4 | Line coverage of `src/` | 0% | 70% | 80% | 90% | `npm run test:coverage` in CI | E01 (tooling), E04 (gate) |
| OKR-5 | Protected endpoints with 401, 403 and 400 API tests | 0% | 100% for 401 | 100% for 401, 403, 400 | Plus 404 and 409 everywhere | API test inventory at each epic close | E01–E04 |
| OKR-6 | Rating-summary mismatches after scripted review sequences | n/a | 0 scripted | 0 scripted plus property-style | Plus consistency script | Integration tests, every CI run | E03, E04 |

## Invariants

- **INV-3 — Owner or admin:** IF a user who is neither owner nor admin changes a movie or review, THEN the API shall reject the request with status 403.
- **INV-5 — Rating consistency:** The API shall keep each movie's review count and average rating equal to the values computed from that movie's reviews after every review change.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-8 — No hash exposure:** The API shall exclude password hashes from every response.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.
- **INV-12 — Hermetic tests:** The test suite shall run without network access to external services.

## Requirements

- **E04-REQ-01 — List users:** WHEN an admin requests `GET /users`, the API shall return a Page of UserDto.
- **E04-REQ-02 — Change role:** WHEN an admin sets a user's role to `user` or `admin`, the API shall save the role and return 200 with the UserDto.
- **E04-REQ-03 — Delete user:** WHEN an admin deletes a user, the API shall remove the user's reviews and then the user, and return 204.
- **E04-REQ-04 (OKR-6) — Ratings after user delete:** WHEN a deleted user's reviews are removed, the users service shall update the rating summary of each affected movie.
- **E04-REQ-05 — Self protection:** IF an admin changes their own role or deletes their own account, THEN the API shall return 403.
- **E04-REQ-06 — Missing user:** IF the target user does not exist, THEN the API shall return 404.
- **E04-REQ-07 — Seed data:** WHEN `npm run seed` runs, the seed script shall create the admin from environment variables, sample users, movies and reviews.
- **E04-REQ-08 — Seed rerun:** IF the seed script runs a second time, THEN the seed script shall create no duplicate records.
- **E04-REQ-09 (OKR-1) — Requirement map:** The README shall map every assignment requirement to its endpoint and at least one test file.
- **E04-REQ-10 — Design decisions:** The README shall list the decision taken on each open gap of the assignment brief.
- **E04-REQ-11 — Run and demo steps:** The README shall give install, seed, run and test steps and a demo script for the required video.
- **E04-REQ-12 (OKR-2) — CI:** WHEN a pull request opens or updates, the CI workflow shall run lint, typecheck and the full test suite.
- **E04-REQ-13 (OKR-4) — Coverage gate:** IF line coverage of `src/` falls below 80%, THEN `npm run test:coverage` shall fail.
- **E04-REQ-14 (OKR-5) — Edge-path tests:** Each admin route shall have API tests for 401, 403 and 400.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** Admins list, promote and remove users | An admin lists users, changes a user's role and deletes a user, whose reviews disappear while every affected movie rating stays correct; admins cannot demote or delete themselves. | E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-14 | INV-3, INV-5, INV-6, INV-8, INV-11 | OKR-5, OKR-6 |
| **S2** A grader goes from clone to demo by following the README | A grader clones the repository, runs the tests, seeds data and demos every requirement in Swagger by following the README, and CI checks every pull request. | E04-REQ-07, E04-REQ-08, E04-REQ-09, E04-REQ-10, E04-REQ-11, E04-REQ-12, E04-REQ-13 | INV-11, INV-12 | OKR-1, OKR-2, OKR-4 |

## Done when

- Admin routes work with self-protection and 401/403/400 tests (E04-REQ-01..06, E04-REQ-14, OKR-5 Good).
- Deleting a user leaves every affected movie summary equal to its recalculation (OKR-6 Good, INV-5).
- A fresh clone following only the README reaches green tests and a seeded Swagger demo (OKR-2 Good).
- README requirement map covers 100% of assignment requirements (OKR-1 Good); coverage gate at 80% passes (OKR-4 Good).

## Boundaries

- Non-goal: deployment to a hosted environment, rate limiting.
- Touch point: GitHub Actions — CI workflow owned here.

## References

- parent — _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md, section Capabilities
- prd — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md, section Epic map (E04)
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md, sections Invariants and decisions, Data model (ERD)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md

## Notes

- Decision: 2026-12-17 — No `prd-epic` needed: the PRD, its saved notes for this epic, the architecture spine and EXPERIENCE.md settle behavior, edge cases and measures; requirements derived here.
- Decision: 2026-12-17 — No `arch-epic` or `ux-epic`: the architecture spine fixes contracts and the ERD, and the product has no screens beyond Swagger UI (Amit approved API only).
- Decision: 2026-12-17 — Waits on epic 3 for reviews and rating updates for the user-delete cascade.
- Decision: 2026-12-17 — Waits on epic 2 for the movie list endpoint that the README demo and requirement map cover.

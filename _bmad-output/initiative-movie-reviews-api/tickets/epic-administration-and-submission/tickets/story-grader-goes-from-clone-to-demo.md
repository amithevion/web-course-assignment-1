---
id: 2
type: story
title: "A grader goes from clone to demo by following the README"
parent: epic-administration-and-submission
covers: [E04-REQ-07, E04-REQ-08, E04-REQ-09, E04-REQ-10, E04-REQ-11, E04-REQ-12, E04-REQ-13]
okrs: [OKR-1, OKR-2, OKR-4]
invariants: [INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
after: [1, "2.2"]
refined: true
hitl: false
risk: medium
---

# A grader goes from clone to demo by following the README

## Description

A grader clones the repository, runs the tests, seeds data and demos every requirement in Swagger by following the README, and CI checks every pull request.

## Requirements

- **E04-REQ-07 — Seed data:** WHEN `npm run seed` runs, the seed script shall create the admin from environment variables, sample users, movies and reviews.
- **E04-REQ-08 — Seed rerun:** IF the seed script runs a second time, THEN the seed script shall create no duplicate records.
- **E04-REQ-09 (OKR-1) — Requirement map:** The README shall map every assignment requirement to its endpoint and at least one test file.
- **E04-REQ-10 — Design decisions:** The README shall list the decision taken on each open gap of the assignment brief.
- **E04-REQ-11 — Run and demo steps:** The README shall give install, seed, run and test steps and a demo script for the required video.
- **E04-REQ-12 (OKR-2) — CI:** WHEN a pull request opens or updates, the CI workflow shall run lint, typecheck and the full test suite.
- **E04-REQ-13 (OKR-4) — Coverage gate:** IF line coverage of `src/` falls below 80%, THEN `npm run test:coverage` shall fail.
- **Docs polish:** The OpenAPI document shall carry a request and response example for every operation.

## Invariants & Boundaries

- Binding invariants: `INV-11` (Docs parity), `INV-12` (Hermetic tests)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-07, 08 | Run seed twice against a test database | Admin, users, movies, reviews exist once each | Integration test |
| E04-REQ-09..11 | Read README | Map covers every brief bullet; decisions and demo script present | Manual review |
| E04-REQ-12 | Open a PR | CI runs lint, typecheck, tests | CI run |
| E04-REQ-13 | test:coverage | Fails below 80%, passes at or above | CLI |

Verify: On a clean machine, following only the README: `npm ci`, `npm test` (green, coverage ≥ 80%), `npm run seed`, `npm run dev`, then the demo script works end to end in Swagger.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-administration-and-submission/epic-administration-and-submission.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#key-flows
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-9, AD-10)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html

## Notes

- README requirement map rows come from the assignment brief bullets (uploads: מטלה 1.docx).

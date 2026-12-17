---
id: 3
type: story
title: "A grader runs, tests and demos the API from one README"
parent: epic-foundation-and-accounts
covers: [E01-REQ-22, E01-REQ-23, E01-REQ-24]
okrs: [OKR-1]
invariants: []
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/assignment-requirements.md
  - _bmad-output/initiative-movie-reviews-api/brief-movie-reviews-api/brief-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
after: [2, "3.2"]
refined: true
hitl: false
risk: low
---

# A grader runs, tests and demos the API from one README

## Description

A grader follows the README to install, test, seed and run the API, finds each assignment requirement mapped to its endpoint and tests, and reads the design decisions and the video demo script. Includes the partner's section by link.

## Requirements

- **E01-REQ-22 (OKR-1) — Requirement map:** The README shall map every assignment requirement A-01 to A-16 to its endpoint or artifact and at least one test.
- **E01-REQ-23 — Design decisions:** The README shall list the decision taken on each open gap of the assignment brief.
- **E01-REQ-24 — Run and demo steps:** The README shall give install, seed, run and test steps and a demo script for the required video.

## Invariants & Boundaries

- Binding invariants: none beyond the epic
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-22 | Script checks each README map row | Every A-xx row present; each cited test file exists | Unit test reading README.md |
| E01-REQ-23 | Read README "Design decisions" | One line per open gap: permissions, creator stored, one review per movie, rating scale, cascades | Manual review |
| E01-REQ-24 | Follow README on a fresh clone | install, test, seed, run and the demo script succeed | Manual run |

Verify: Following only the README on a fresh clone works end to end; the requirement map has a row for each of A-01 to A-16 with an endpoint or artifact and a test file that exists.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#key-flows
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-9, AD-15)
- source — _bmad-output/initiative-movie-reviews-api/assignment-requirements.md
- source — _bmad-output/initiative-movie-reviews-api/brief-movie-reviews-api/brief-movie-reviews-api.md
- source — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html

## Notes

- Seed and CI belong to the partner; the README links their commands and `docs/catalog-admin.md`.
- Decision: 2026-12-17 — The README-map test (`tests/unit/readme-map.test.ts`) checks file existence only for Half A rows; partner rows are marked "partner" and are checked at the integration checkpoint, so Half A CI stays green.

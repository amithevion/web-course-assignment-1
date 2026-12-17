---
type: epic
title: "Foundation and accounts"
parent: initiative-movie-reviews-api
covers: [CAP-1, CAP-7]
okrs: [OKR-2, OKR-3, OKR-4, OKR-5]
invariants: [INV-2, INV-6, INV-7, INV-8, INV-9, INV-10, INV-11, INV-12]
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

# Foundation and accounts

## Description

Sets up the service skeleton every later epic reuses (config, health, error shape, validation, Swagger, test harness, lint) and delivers register, login, own profile, the authentication middleware and the role guard. Source: PRD E01.

## Outcome

A new user registers, logs in and calls `GET /users/me` with the token, and all three test layers run green with `npm test`.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Commands from fresh clone to passing tests, no external services | n/a | ≤ 3 commands | `npm ci && npm test` | Plus CI green on every PR | CI on main; fresh-clone check at E04 close | E01, E04 |
| OKR-3 | Routes documented in Swagger with examples | 0% | 100% listed | 100% with schemas and examples | Plus failing test when undocumented | Docs-parity API test, every CI run | E01 (test), E02–E04 |
| OKR-4 | Line coverage of `src/` | 0% | 70% | 80% | 90% | `npm run test:coverage` in CI | E01 (tooling), E04 (gate) |
| OKR-5 | Protected endpoints with 401, 403 and 400 API tests | 0% | 100% for 401 | 100% for 401, 403, 400 | Plus 404 and 409 everywhere | API test inventory at each epic close | E01–E04 |

## Invariants

- **INV-2 — Authenticated writes:** IF a create, update or delete request has no valid access token, THEN the API shall reject the request with status 401.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-7 — Password secrecy:** The API shall store passwords only as salted hashes.
- **INV-8 — No hash exposure:** The API shall exclude password hashes from every response.
- **INV-9 — Validate first:** IF a request body, query or path parameter fails validation, THEN the API shall reject the request with status 400 before any database write.
- **INV-10 — Self-registered role:** The API shall assign the role `user` to every self-registered account.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.
- **INV-12 — Hermetic tests:** The test suite shall run without network access to external services.

## Requirements

- **E01-REQ-01 — Register:** WHEN a visitor submits a valid name, email and password, the API shall create a User and return 201 with an AuthResult.
- **E01-REQ-02 — Duplicate email:** IF the email is already registered, THEN the API shall reject the registration with status 409.
- **E01-REQ-03 — Password rules:** IF the password is shorter than 8, longer than 72, or lacks a letter or a digit, THEN the API shall return 400.
- **E01-REQ-04 — Login:** WHEN a user submits a matching email and password, the API shall return 200 with an AuthResult holding a signed access token.
- **E01-REQ-05 — Bad credentials:** IF the email is unknown or the password does not match, THEN the API shall return 401 with one shared message.
- **E01-REQ-06 — Own profile:** WHEN an authenticated user requests `GET /users/me`, the API shall return 200 with that user's UserDto.
- **E01-REQ-07 — Invalid token:** IF a protected request has a missing, malformed, expired or wrongly signed token, THEN the API shall return 401.
- **E01-REQ-08 — Deleted user token:** IF the token's user no longer exists, THEN the API shall return 401.
- **E01-REQ-09 — Role guard:** IF a user without the admin role calls an admin-only route, THEN the API shall return 403.
- **E01-REQ-10 — Health:** WHEN a client requests `GET /health`, the API shall return 200 with the service status and the database state.
- **E01-REQ-11 — Docs served:** The API shall serve Swagger UI at `/api-docs` and the OpenAPI JSON at `/api-docs.json`.
- **E01-REQ-12 (OKR-3) — Docs parity test:** IF a registered route has no matching OpenAPI operation, THEN the docs-parity test shall fail.
- **E01-REQ-13 — Unknown route:** IF a request matches no route, THEN the API shall return 404 in the ErrorResponse shape.
- **E01-REQ-14 — Unexpected error:** IF an unhandled error occurs, THEN the API shall return 500 with code `INTERNAL_ERROR` and no stack trace.
- **E01-REQ-15 — Config check:** IF a required environment variable is missing or invalid at startup, THEN the server shall exit with a message naming the variable.
- **E01-REQ-16 (OKR-2) — One-command tests:** The test suite shall run unit, integration and API tests through `npm test` without an external database.
- **E01-REQ-17 (OKR-4) — Coverage report:** WHEN `npm run test:coverage` runs, the test runner shall report line coverage for `src/`.
- **E01-REQ-18 — Quality scripts:** The project shall provide `npm run lint` and `npm run typecheck` scripts that pass on the main branch.
- **E01-REQ-19 (OKR-5) — Edge-path tests:** Each protected route in this epic shall have API tests for 401, and for 403 and 400 where they apply.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** Visitors register and log in | A visitor registers and logs in through the documented API, on a service that already has config checks, health, the error shape, validation, Swagger and all three test layers. | E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18 | INV-6, INV-7, INV-8, INV-9, INV-10, INV-11, INV-12 | OKR-2, OKR-3, OKR-4 |
| **S2** Members use their token on protected routes | A logged-in member reads their own profile with the token, and protected or admin-only routes reject missing, bad or insufficient tokens. | E01-REQ-06, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-19 | INV-2, INV-6, INV-8 | OKR-5 |

## Done when

- `npm ci && npm test` passes with unit, integration and API suites and no external database (OKR-2 Good, INV-12).
- Register, login and `GET /users/me` work in Swagger UI with the Authorize button (E01-REQ-01, E01-REQ-04, E01-REQ-06).
- The docs-parity test passes for every route in this epic (OKR-3, INV-11).
- API tests cover 401, 403 and 400 for this epic's protected routes (OKR-5 Good).

## Boundaries

- Non-goal: admin user management (E04), refresh tokens, logout.
- Touch point: MongoDB connection and test database helpers — owned here, reused by E02–E04.

## References

- parent — _bmad-output/initiative-movie-reviews-api/initiative-movie-reviews-api.md, section Capabilities
- prd — _bmad-output/initiative-movie-reviews-api/prd-movie-reviews-api/prd-movie-reviews-api.md, section Epic map (E01)
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md, sections Invariants and decisions, Data model (ERD)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md

## Notes

- Decision: 2026-12-17 — No `prd-epic` needed: the PRD, its saved notes for this epic, the architecture spine and EXPERIENCE.md settle behavior, edge cases and measures; requirements derived here.
- Decision: 2026-12-17 — No `arch-epic` or `ux-epic`: the architecture spine fixes contracts and the ERD, and the product has no screens beyond Swagger UI (Amit approved API only).

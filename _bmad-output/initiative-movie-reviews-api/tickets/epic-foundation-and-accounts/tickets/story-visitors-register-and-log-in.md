---
id: 1
type: story
title: "Visitors register and log in on the shared skeleton"
parent: epic-foundation-and-accounts
covers: [E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-20, E01-REQ-21]
okrs: [OKR-2, OKR-4]
invariants: [INV-2, INV-6, INV-7, INV-8, INV-9, INV-10, INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: []
refined: true
hitl: true
risk: high
---

# Visitors register and log in on the shared skeleton

## Description

A visitor registers and logs in through the API, on a skeleton that already has config checks, health, the error shape, validation, `defineRoute`, working `authenticate`/`authorize`/`assertOwnerOrAdmin`, the test harness and every shared contract file from the pair contract. The contract files go out first as their own PR; the partner reviews and approves it (the human step).

## Requirements

- **E01-REQ-01 — Register:** WHEN a visitor submits a valid name, email and password, the API shall create a User and return 201 with an AuthResult.
- **E01-REQ-02 — Duplicate email:** IF the email is already registered, THEN the API shall reject the registration with status 409.
- **E01-REQ-03 — Password rules:** IF the password is shorter than 8, longer than 72, or lacks a letter or a digit, THEN the API shall return 400.
- **E01-REQ-04 — Login:** WHEN a user submits a matching email and password, the API shall return 200 with an AuthResult holding a signed access token.
- **E01-REQ-05 — Bad credentials:** IF the email is unknown or the password does not match, THEN the API shall return 401 with one shared message.
- **E01-REQ-07 — Invalid token:** IF a protected request has a missing, malformed, expired or wrongly signed token, THEN the API shall return 401.
- **E01-REQ-08 — Deleted user token:** IF the token's user no longer exists, THEN the API shall return 401.
- **E01-REQ-09 — Role guard:** IF a user without the admin role calls an admin-only route, THEN the API shall return 403.
- **E01-REQ-10 — Health:** WHEN a client requests `GET /health`, the API shall return 200 with the service status and the database state.
- **E01-REQ-13 — Unknown route:** IF a request matches no route, THEN the API shall return 404 in the ErrorResponse shape.
- **E01-REQ-14 — Unexpected error:** IF an unhandled error occurs, THEN the API shall return 500 with code `INTERNAL_ERROR` and no stack trace.
- **E01-REQ-15 — Config check:** IF a required environment variable is missing or invalid at startup, THEN the server shall exit with a message naming the variable.
- **E01-REQ-16 (OKR-2) — One-command tests:** The test suite shall run unit, integration and API tests through `npm test` without an external database.
- **E01-REQ-17 (OKR-4) — Coverage report:** WHEN `npm run test:coverage` runs, the test runner shall report line coverage for `src/`.
- **E01-REQ-18 — Quality scripts:** The project shall provide `npm run lint` and `npm run typecheck` scripts that pass on the main branch.
- **E01-REQ-20 — Shared contract:** The contract PR shall contain every file and signature that sections 3.2 to 3.6 of the pair contract name.
- **E01-REQ-21 — Partner routers:** The app shall mount the partner's movies, admin and docs routers, which start as empty exported routers.
- **Role on register:** WHEN a visitor registers, the API shall store the role `user` whatever the request body holds.
- **Hash stored:** WHEN a User is created, the users service shall store a bcrypt hash and never the plain password.
- **No hash out:** The API shall exclude `passwordHash` from every register and login response.
- **Route docs:** WHEN this story registers a route, `defineRoute` shall add its OpenAPI operation with request and response examples.
- **Env example:** The repository shall include `.env.example` listing every configuration key.
- **Config keys:** The config module shall require `MONGODB_URI` and `JWT_SECRET` (32+ characters) and default `PORT`, `JWT_EXPIRES_IN` and `BCRYPT_ROUNDS`.
- **Optional admin keys:** The config module shall accept `ADMIN_EMAIL` and `ADMIN_PASSWORD` as optional keys for the partner's seed script.
- **Dependencies:** The contract PR `package.json` shall list every Stack dependency and every script the architecture spine names, including `seed`.
- **Mount paths:** The app shall mount auth, users, reviews, movies and admin routers at `/api/v1`, and the docs router at the root.
- **Path form:** `defineRoute` shall take OpenAPI paths such as `/movies/{id}` and register them in Express as `/movies/:id`.
- **Paging rule:** `parsePaging` shall accept limit 1 to 100, default 20, and page 1 or more, default 1; other values give 400.
- **Movie model once:** `src/contracts/movie-schema.ts` shall register the `Movie` model once and reuse `mongoose.models.Movie` when it exists.
- **Middleware ready:** The contract PR shall ship working `authenticate`, `authorize` and `assertOwnerOrAdmin` with the signatures in pair contract section 3.4.
- **Error 500 text:** IF an unhandled error occurs, THEN the error handler shall send the message "Something went wrong. Try again."

## Invariants & Boundaries

- Binding invariants: `INV-2` (Authenticated writes), `INV-6` (Error shape), `INV-7` (Password secrecy), `INV-8` (No hash exposure), `INV-9` (Validate first), `INV-10` (Self-registered role), `INV-11` (Docs parity), `INV-12` (Hermetic tests)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | POST /auth/register valid body | 201, AuthResult with user (role user) and token | API test |
| E01-REQ-02 | Register same email twice | 409, code CONFLICT | API test |
| E01-REQ-03 | Password "short1" / "lettersonly" | 400, details path password; users count stays 0 | API test |
| E01-REQ-04 | POST /auth/login correct credentials | 200, token verifies with JWT_SECRET | API test |
| E01-REQ-05 | Unknown email; wrong password | 401, same message for both | API test |
| INV-10 | Register with body role "admin" | 201, stored role user | API test |
| E01-REQ-07, 08 | No header; "Bearer abc"; expired; wrong secret; deleted user | 401 UNAUTHORIZED each, on a test route using authenticate | API test |
| E01-REQ-09 | authorize("admin") with a user token | 403 FORBIDDEN | API test on a test route |
| E01-REQ-10 | GET /health | 200, status ok and database connected | API test |
| E01-REQ-13 | GET /api/v1/nope | 404, ErrorResponse shape | API test |
| E01-REQ-14 | Handler throws plain Error | 500, INTERNAL_ERROR, no stack in body | Unit test of error handler |
| E01-REQ-15 | Missing JWT_SECRET | Config parse throws naming JWT_SECRET | Unit test |
| E01-REQ-20 | List `src/contracts/` exports; MovieRatings and ReviewCascade defaults | All pair-contract names exist; stubs behave per contract section 5 | Unit test |
| E01-REQ-21 | Test adds GET /ping to exported moviesRouter, then calls /api/v1/ping through createApp() | 200; same for adminRouter at /api/v1 and docsRouter at root | API test |
| MovieRatings stub | applyRatingDelta(+1,+4), (+1,+2), (-2,-6); setRatingTotals(3,12) | count/sum/average 1/4/4, 2/6/3, 0/0/null, 3/12/4 | Integration test |
| Paging rule | limit 0, 101, "x"; page 0 | 400 each | Unit test |
| Mount paths | defineRoute path /x/{id} | Express answers /api/v1/x/abc; OpenAPI has /x/{id} | Unit test |
| Route docs | openApiRegistry after app build | Has operations for /health, /auth/register, /auth/login with examples | Unit test |
| INV-7, INV-8 | Register then read DB and response | DB holds bcrypt hash; response has no passwordHash | Integration + API test |
| E01-REQ-16..18 | npm test, test:coverage, lint, typecheck | All exit 0; coverage report printed | CLI |

Verify: On a fresh clone, `npm ci && npm test` passes; `POST /auth/register` then `POST /auth/login` return a token; a duplicate email gets 409; `src/contracts/` matches the pair contract.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#voice-and-tone
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-1, AD-2, AD-3, AD-9, AD-10, AD-11, AD-12, AD-14, AD-15)
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — JWT expiry default `1d` through `JWT_EXPIRES_IN` (architecture AD-4; PRD saved note).
- Decision: 2026-12-17 — The 500 message is "Something went wrong. Try again." (EXPERIENCE.md wins over the AD-3 wording).
- Partner routers live in `src/modules/movies/movies.routes.ts` (`moviesRouter`), `src/modules/admin/admin.routes.ts` (`adminRouter`) and `src/docs/docs.routes.ts` (`docsRouter`); the contract PR creates them empty.
- INV-12: `mongodb-memory-server` downloads its MongoDB binary on first run; the README and CI cache it.
- Ship in two PRs: (1) contract PR with skeleton and `src/contracts/`, test helpers and stubs; (2) register and login.
- Risk high: the partner builds on this skeleton. Extra check: run the fresh-clone steps by hand before merge.

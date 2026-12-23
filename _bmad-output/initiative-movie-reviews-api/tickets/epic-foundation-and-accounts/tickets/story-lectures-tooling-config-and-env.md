---
id: 8
type: story
title: "Tooling, config and env follow the lectures"
parent: epic-foundation-and-accounts
covers: [E01-REQ-46, E01-REQ-47, E01-REQ-48, E01-REQ-49, E01-REQ-50, E01-REQ-51, E01-REQ-52, E01-REQ-53, E01-REQ-54, E01-REQ-55, E01-REQ-56, E01-REQ-57, E01-REQ-58, E01-REQ-59, E01-REQ-60, E01-REQ-61, E01-REQ-62, E01-REQ-63, E01-REQ-64]
okrs: [OKR-2, OKR-4]
invariants: [INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [7]
refined: true
hitl: false
risk: medium
---

# Tooling, config and env follow the lectures

## Description

Batch 1 of the lecture-conformance work (`lectures-checklist.md`, section 4). The package scripts and fields, `tsconfig.json`, ESLint, Jest config, the test env file and the env variable names move to what the lecture decks show. The zod `config` module is replaced by `dotenv.config()` and direct `process.env` reads, and the tests run against a local MongoDB instead of an in-memory one. No HTTP behavior changes.

## Requirements

- **E01-REQ-46 — Package fields:** The `package.json` shall declare `main` as `dist/src/server.js`, plus an `author` and the `ISC` license.
- **E01-REQ-47 — Lecture scripts:** The package scripts shall include `devstart`, `start`, `lint`, `format`, `typecheck`, `test`, `test_auth`, `test_review` and `test_user`, with the commands in the lectures checklist.
- **E01-REQ-48 — No extra scripts:** The package scripts shall omit `build`, `test:coverage` and `seed`.
- **E01-REQ-49 — One tsconfig:** WHEN `tsc` runs, the compiler shall read the single `tsconfig.json` and emit CommonJS to `dist/src/server.js`.
- **E01-REQ-50 — Lecture compiler options:** The `tsconfig.json` shall hold the lecture options, plus an extra option only where `lectures.md` records the reason.
- **E01-REQ-51 — ESLint globals:** The ESLint config shall set Node globals from the `globals` package.
- **E01-REQ-52 — ESLint rules:** The ESLint config shall not enable `consistent-type-imports`.
- **E01-REQ-53 — Jest config:** The `jest.config.ts` shall hold only `preset`, `testEnvironment`, `roots`, `setupFiles`, `testMatch`, `testTimeout` and `slowTestThreshold` (the last one added 2026-12-23).
- **E01-REQ-54 — Test env file:** WHEN Jest starts a test file, the root `jest.setup.ts` shall load `.env.test` with `dotenv`.
- **E01-REQ-55 — Real test database:** The test suite shall use the MongoDB at `MONGO_URI` from `.env.test`, database `movie-reviews-test`.
- **E01-REQ-56 — No memory server:** The project shall not depend on `mongodb-memory-server`.
- **E01-REQ-57 — Env names:** The `.env.example` and `.env.test` files shall name `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `PORT`, `TOKEN_EXPIRATION` and `REFRESH_TOKEN_EXPIRATION`.
- **E01-REQ-58 — Old names gone:** The env files shall not name `MONGODB_URI`, `TOKEN_SECRET`, `BCRYPT_ROUNDS` or `NODE_ENV`.
- **E01-REQ-59 — Env read in place:** The app shall call `dotenv.config()` at start and read `process.env.<NAME>` where it uses a value.
- **E01-REQ-60 — Expiry read at sign time:** WHEN the API signs a token, it shall read the token expiry from `process.env` at that call.
- **E01-REQ-61 — Salt rounds:** WHEN the API hashes a password, it shall call `bcrypt.genSalt(10)` and then `bcrypt.hash(password, salt)`.
- **E01-REQ-62 — Dependencies:** The `package.json` shall list `body-parser`, `@types/body-parser` and `globals`.
- **E01-REQ-63 — Docs agree with tooling:** The README, `lectures.md` and the env parts of the pair contract shall name the new variables, `.env.test` and the local MongoDB.
- **E01-REQ-64 — Merged branches deleted:** The repository shall delete the head branch of each merged pull request, including the `a/*` branches merged so far.

## Invariants & Boundaries

- Binding invariants: `INV-12` (Hermetic tests): the test database is a MongoDB on `127.0.0.1`, which is not an external service.
- Must not change: the HTTP API, routes, status codes and bodies; no test is skipped, disabled or weakened. Tests of removed code (the zod config module, the in-memory MongoDB setup) are replaced by tests of the new files.
- Boundary: models, controllers, `src/middleware/` and the app promise are Batch 2; route files are Batch 3; every HTTP change is the API batch; the test restructure is Batch 4.
- Supersedes: E01-REQ-15 (config check), E01-REQ-16 and E01-REQ-30 (no external database, `.testenv`), E01-REQ-17 (`test:coverage`), E01-REQ-29 and E01-REQ-31 (Jest settings, scripts).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-46, E01-REQ-47, E01-REQ-48, E01-REQ-62 | Read `package.json` | Fields, scripts and dependencies as listed; no `build`, `test:coverage`, `seed` | Unit test |
| E01-REQ-49, E01-REQ-50 | `npx tsc`; read `tsconfig.json` | Emits `dist/src/server.js`; only the lecture options and the recorded extras; no `tsconfig.build.json` | CLI, unit test |
| E01-REQ-51, E01-REQ-52 | `npm run lint`; read `eslint.config.mjs` | Exits 0 with Node globals and no `consistent-type-imports` rule | CLI, unit test |
| E01-REQ-53, E01-REQ-54 | Import `jest.config.ts`; run a test | Only the six keys; `.env.test` values are in `process.env` | Unit test |
| E01-REQ-55, E01-REQ-56 | `npm test` with the local MongoDB | The API suite connects to `movie-reviews-test` at `MONGO_URI`; no in-memory server starts | CLI |
| E01-REQ-57, E01-REQ-58 | Parse `.env.example` and `.env.test` | The listed names exist; the removed names are absent | Unit test |
| E01-REQ-59, E01-REQ-60 | Set `process.env.TOKEN_EXPIRATION` between two sign calls | The second token carries the new expiry; `src/config/` is gone | Unit test |
| E01-REQ-61 | Hash a password | The hash is a bcrypt hash with cost 10 | Integration test |
| E01-REQ-63 | Read README, `lectures.md`, pair contract | They name `MONGO_URI`, `ACCESS_TOKEN_SECRET`, `.env.test`, the local MongoDB | Unit test, review |
| E01-REQ-64 | `git branch -r` | The merged `a/*` branches are gone; auto-delete is on | Manual check |

Verify: `npm ci && npm run lint && npm run typecheck && npm test` passes with a local MongoDB running; `npx prettier --check .` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- source — _bmad-output/initiative-movie-reviews-api/lectures-checklist.md, section 4, Batch 1
- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Amit asked that the code follows the lecture decks strictly, including names and structure, and accepted HTTP API changes; the audit is `lectures-checklist.md`. This story is its Batch 1 (rows S1, S4-S7, S9, S10, S12, S14-S16, S18, S19, T1-T3, T5-T8, T9-T12, X2, G3).
- Decision: 2026-12-17 — The `test_auth`, `test_review` and `test_user` scripts are added now, as the checklist lists them, although `src/tests/auth.test.ts`, `review.test.ts` and `user.test.ts` appear only in Batch 4; until then they report "no tests found".
- Decision: 2026-12-17 — E01-REQ-64 is only partly met by the build: the local branches are deleted, but deleting the 11 remote branches and turning on auto-delete needs the owner (the build session was refused). The command is in the plan's Implementation Notes.
- Decision: 2026-12-17 — `body-parser` is added as a dependency only; `app.ts` starts using it in Batch 2.

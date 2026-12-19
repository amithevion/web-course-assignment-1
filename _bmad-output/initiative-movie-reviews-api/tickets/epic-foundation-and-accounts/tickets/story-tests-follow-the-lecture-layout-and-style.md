---
id: 12
type: story
title: "Tests follow the lecture layout and style"
parent: epic-foundation-and-accounts
covers: [E01-REQ-156, E01-REQ-157, E01-REQ-158, E01-REQ-159, E01-REQ-160, E01-REQ-161, E01-REQ-162, E01-REQ-163, E01-REQ-164, E01-REQ-165, E01-REQ-166, E01-REQ-167, E01-REQ-168, E01-REQ-169, E01-REQ-170, E01-REQ-171]
okrs: [OKR-2, OKR-4]
invariants: [INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [11]
refined: true
hitl: false
risk: medium
---

# Tests follow the lecture layout and style

## Description

The test batch of the lecture-conformance work (`lectures-checklist.md` section 2.10 rows X3 to X12 and section 4 "Batch 4"; the thread calls it batch 5). The tests take the lecture layout and style (02 A s46 to s54, 02 B s20 to s27): the API tests become flat files named after the resource, the unit and integration files are renamed after the module under test, the shared helpers go, each file writes its own `beforeAll` and `afterAll`, tests are chained and use `test(`, `request(app)`, `res.statusCode` and the `JWT <token>` header, and members register and log in in setup. No HTTP or production code changes; every behavior that was tested stays tested.

## Requirements

- **E01-REQ-156 — Flat API test files:** The tests of the running app shall live in flat files named `auth`, `review`, `user`, `docs`, `app` and `health` under `src/tests/`.
- **E01-REQ-157 — No old folders:** The folders `src/tests/api/` and `src/tests/helpers/` shall not exist.
- **E01-REQ-158 — Test file names:** The unit and integration test files shall take snake_case names after the module under test, such as `unit/token_service.test.ts`.
- **E01-REQ-159 — No test helpers:** No test shall import `setupTestDb`, `api`, `createUser`, `loginAs`, `bearer` or `insertMovie`.
- **E01-REQ-160 — Inline hooks:** Each test file that uses the database shall await `appPromise` in its own `beforeAll` and empty its collections with `deleteMany`.
- **E01-REQ-161 — Connection close:** Each test file that uses the database shall close the connection in `afterAll((done) => { mongoose.connection.close(); done(); })`.
- **E01-REQ-162 — Test style:** The tests shall use `test(` and not `it(`, call the app with `request(app)`, and check statuses with `res.statusCode`.
- **E01-REQ-163 — Chained API tests:** The API test files shall hold no `beforeEach` database clean, so the tests of one `describe` run in order and share state.
- **E01-REQ-164 — Sign-in in setup:** WHEN an API test file needs a member, it shall register the member in `beforeAll`, log in, and send `Authorization: JWT <token>`.
- **E01-REQ-165 — Index test:** WHEN `GET /` is called, a test in `auth.test.ts` shall expect 200.
- **E01-REQ-166 — Token tests:** The auth tests shall cover a tampered token, a token that expired after 3 seconds, refresh and its reuse, and logout.
- **E01-REQ-167 — Missing password:** WHEN a login body has no password, a test shall expect 400 with the message `Password is required.`.
- **E01-REQ-168 — Test scripts:** The scripts `test_auth`, `test_review` and `test_user` shall each run the matching flat file.
- **E01-REQ-169 — Coverage kept:** Every behavior tested before the restructure shall still be tested after it.
- **E01-REQ-170 — Line coverage:** The line coverage of the production code shall not fall below the value it had before the restructure.
- **E01-REQ-171 — Docs agree:** The README, `lectures.md`, the checklist and the pair contract (version 5.1) shall name the new test files.

## Invariants & Boundaries

- Binding invariant: `INV-12` (the tests use the local MongoDB at `MONGO_URI` from `.env.test`).
- Boundary: no HTTP or production code changes; the only code deleted is test helper code that no test needs any more.
- Boundary: the unit, integration and API levels stay (checklist row X15, KEEP). Integration tests that need a clean database per test clean the collections they use in their own `beforeEach`; the API files do not.
- Half B writes `src/tests/movie.test.ts` to the same skeleton.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-156, E01-REQ-157, E01-REQ-158, E01-REQ-159 | List `src/tests` | Flat API files and snake_case unit and integration files; no `api/` or `helpers/` folder | Structure unit test, review |
| E01-REQ-160, E01-REQ-161, E01-REQ-162, E01-REQ-163, E01-REQ-164 | Read the test files | Inline hooks, `test(`, `res.statusCode`, no `beforeEach` clean in API files, register and login in setup | Structure unit test, review |
| E01-REQ-165, E01-REQ-166, E01-REQ-167 | Run `npm run test_auth` | The index, register, login, tamper, timeout, refresh, reuse, logout and missing-password tests pass | API tests |
| E01-REQ-168 | Run `test_auth`, `test_review`, `test_user` | Each runs its file | Tooling unit test |
| E01-REQ-169, E01-REQ-170 | Run `npm test` | All suites pass; line coverage of the production code is not lower than before; the plan's inventory maps every old test to a new one | Coverage report, plan inventory |
| E01-REQ-171 | Read README, `lectures.md`, checklist and pair contract | They name the new files; the contract is 5.1 | Unit test, review |

Verify: `npm ci && npm run lint && npm run typecheck && npm test` passes with a local MongoDB running; `npx prettier --check .` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- predecessor — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-the-http-api-follows-the-lectures.md
- source — _bmad-output/initiative-movie-reviews-api/lectures-checklist.md, sections 2.10 and 4, Batch 4
- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-19 — Amit asked for the code to follow the slides strictly, including the tests. This story is the test batch of `lectures-checklist.md` (rows X3 to X12 and the 3.3 test line).

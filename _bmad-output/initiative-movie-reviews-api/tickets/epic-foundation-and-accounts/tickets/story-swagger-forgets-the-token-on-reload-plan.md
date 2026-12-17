---
title: 'Swagger UI forgets the token when the page reloads'
type: feature
ticket: '7'
created: '2026-12-17'
status: built
baseline_revision: '5616d5e130ae1bff547160fddcc3768837a32d9b'
route: full
route_source: pinned
risk: low
review: quick
review_source: pinned
lenses_ran: [self-review]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-41, E01-REQ-42, E01-REQ-43, E01-REQ-44, E01-REQ-45; OKR-3; INV-11, INV-12

**Problem:** Story 1.4 set `persistAuthorization: true`, so Swagger UI stores the access token in `localStorage` and a reload keeps it. A real client app would hold the token in memory only, and Amit wants the demo to behave the same ("if it would not work like that in a real app, do not let it work like that here").

**Approach:** Set `persistAuthorization: false` explicitly (keep `validatorUrl: null`), change the OpenAPI description to say the token is held only for the open page, and update the tests and every doc that describes the old behavior. Story 1.4's files get a note that this story supersedes it.

## Boundaries & Constraints

**Always:** INV-11 (docs parity: the document stays complete), INV-12 (hermetic tests). Keep in the description: base URL `/api/v1`, reading needs no token, register, login, copy `accessToken`, Authorize, `JWT <token>` also works, 15 minutes, `POST /auth/refresh`. Keep it short. Write tests before the code.

**Never:** Change API routes, token lifetime or schemes. Touch the pair contract (it does not mention token storage). Rewrite history in story 1.4 files: add a superseded note instead. Weaken or skip a test.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-42 | Init script options | GET /api-docs/swagger-ui-init.js | contains `"persistAuthorization": false` and `"validatorUrl": null`; never `"persistAuthorization": true` | No error expected |
| E01-REQ-44 | Description | GET /api-docs.json | `info.description` says the token is held only for the open page and to click Authorize again after a reload; it does not say the token is kept | No error expected |
| E01-REQ-41, E01-REQ-43 | Browser reload | Authorize, reload `/api-docs` | Authorize shows unlocked; no token is sent | Manual check |
| E01-REQ-45 | Docs wording | README, DESIGN.md, EXPERIENCE.md, UX summary | None says the token survives a reload | Review by search |
| INV-11, INV-12 | Other docs tests | `npm test` | Parity, examples and offline tests stay green | No error expected |

</frozen-after-approval>

## Code Map

- `src/routes/docs_routes.ts:27` -- `swaggerOptions` holds `persistAuthorization: true`; becomes `false` with a comment.
- `src/docs/openapi-document.ts:21` -- `DESCRIPTION` second paragraph ends "Swagger UI keeps the token across reloads."
- `src/tests/api/docs.test.ts:47,167` -- description test (extend) and init-script test titled "keeps the token between reloads" that asserts `true`.
- `README.md:95,298` -- Swagger step 2 and demo step 16 describe the kept token.
- `_bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md:85`, `EXPERIENCE.md:87`, `ux-system-movie-reviews-api.md:46` -- old behavior.
- `.../tickets/story-graders-explore-the-api-in-swagger.md:37` and `-plan.md:48` -- 1.4 requirement and matrix row; add a superseded note, keep the text.
- Not touched: pair contract (no mention), `mockups/swagger-docs.html` (no mention; it already shows the unlocked state).

## Tasks & Acceptance

**Execution:**
- [x] `src/tests/api/docs.test.ts` -- assert `"persistAuthorization": false`, `true` absent, new title; description test checks the memory-only wording and no "keeps the token" -- tests first, must fail
- [x] `src/routes/docs_routes.ts` -- `persistAuthorization: false` with a comment -- E01-REQ-42
- [x] `src/docs/openapi-document.ts` -- description says the token is held only for the open page; after a reload click Authorize again -- E01-REQ-44
- [x] `README.md`, DESIGN.md, EXPERIENCE.md, UX summary -- describe memory-only token -- E01-REQ-45
- [x] Story 1.4 ticket and plan -- superseded-by-1.7 note -- keeps history honest

**Acceptance Criteria:**
- E01-REQ-42: WHEN the init script is requested, it shall hold `"persistAuthorization": false`, `"validatorUrl": null` and no `"persistAuthorization": true`.
- E01-REQ-44: WHEN `/api-docs.json` is requested, the description shall tell the user to click Authorize again after a reload.
- E01-REQ-45: No README or design file shall say that the token survives a reload.
- INV-11, INV-12: `npm run lint`, `npm run typecheck`, `npm run build`, `npx prettier --check .`, `npm test` and `npx jest` exit 0.

## Implementation Notes

Decisions made without the user (the run was non-interactive, no subagents):

- Tests first: the two changed docs tests failed (2 of 22) before the code change and pass after.
- The main checkout's `node_modules` lacked Jest, so the worktree symlink was removed and `npm ci` ran in the worktree.
- New requirements E01-REQ-41 to 45 continue the epic numbering; the pair contract was not changed (it says nothing about token storage), so no version bump.
- `persistAuthorization: false` is written out although it is the Swagger UI default. The description now says "The token is held only for the open page: after a reload, click **Authorize** again." and keeps the other facts.
- Story 1.4's ticket and plan keep their old text and get a superseded note. The Swagger mockup does not mention persistence and already shows the unlocked state, so it is unchanged.
- E01-REQ-41 and E01-REQ-43 are browser behavior; no browser is in the test suite (INV-12), so they rest on the option test and the manual check. The manual check was not run in a browser here.
- Checks: lint, typecheck, build, `prettier --check .`, `npm test` and `npx jest` exit 0 (58 suites, 714 tests).

## Plan Change Log

## Review Triage Log

No review subagent was available (the run forbids subagents), so the quick lens was a self-review of the diff against the plan. No high or medium findings; nothing deferred. One low, kept as is: the code comment in `docs_routes.ts` names story 1.7, which is fine as history.

## Design Notes

`persistAuthorization: false` is already the Swagger UI default; it is written out so the intent is visible. Swagger UI then keeps the token in its in-page state only, so a reload clears it. E01-REQ-41 and E01-REQ-43 are browser behavior and are covered by the option test plus a manual check; a headless-browser test is out of scope (INV-12, no browser in the suite).

## Verification

**Commands:**
- `npx jest src/tests/api/docs.test.ts` -- expected: fails before the code change, passes after
- `npm run lint && npm run typecheck && npm run build && npx prettier --check . && npm test && npx jest` -- expected: exit 0
- `uv run _bmad/method/scripts/tickets.py --project-root . trace` -- expected: clean

**Manual checks:**
- Run the built server, open `/api-docs`, Authorize, reload: the lock is open.

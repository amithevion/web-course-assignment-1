---
title: "Sprint plan — Half A (Amit)"
status: final
created: 2026-12-17
updated: 2026-12-17
sources:
  - _bmad-output/initiative-movie-reviews-api/tickets/tickets.toml
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

# Sprint plan — Half A (Amit)

Backlog state from `tickets.py status` / `next` on 2026-12-17: 5 refined stories, 0 blocked by unknowns, readiness check passed after fixes (trace clean, spec lint clean). Longest chain: 1.1 → 3.1 → 3.2 → 1.3.

## Waves

| Wave | Story | Branch | Runs with | Waits on | Stubs used | Risk |
|---|---|---|---|---|---|---|
| 1 | 1.1 Visitors register and log in on the shared skeleton — PR 1: contract; PR 2: register and login | `a/contract`, `a/register-login` | — | — | `MovieRatings` and `ReviewCascade` defaults; empty partner routers | high |
| 2 | 1.2 Members use their token on protected routes | `a/token-profile` | 3.1 | 1.1 | — | medium |
| 2 | 3.1 Members review a movie and its rating totals follow | `a/reviews-ratings` | 1.2 | 1.1 | `MovieRatings` stub, `insertMovie` | high |
| 3 | 3.2 Members list their own reviews, and partner deletes clean up reviews | `a/my-reviews-cascade` | — | 3.1 | — | medium |
| 4 | 1.3 A grader runs, tests and demos the API from one README | `a/readme` | — | 1.2, 3.2 | partner rows marked "partner" | low |

Wave 2 runs two stories in parallel on separate branches: 1.2 changes only the users module and its tests; 3.1 changes only the reviews module and its tests.

## Per-story loop

1. Build with `bmad-build` (Sonnet, effort high) on the story's branch.
2. Review with `bmad-code-review` (Opus, effort high) in a fresh context.
3. Open a PR. Merge when the review approves and `npm run lint`, `npm run typecheck` and `npm test` pass; otherwise run an improvement round and review again.

## Gates

- **Contract PR (1.1, PR 1):** the partner reviews and approves it (`hitl: true`). Story 1.1 PR 2 and wave 2 can be built on top of the contract branch while that approval is pending, but nothing merges to `main` before it.
- **Integration checkpoint:** after the partner's half merges, replace stubs, run the full suite and the README demo script together; story 1.3's partner rows are checked then.

## Not in this sprint

Partner (Half B): movies CRUD and discovery, admin users, seed script, CI. (Swagger UI and the docs-parity test moved to Half A as story 1.4 in pair contract 3.4, branch `a/swagger-ui`, after 1.3.)

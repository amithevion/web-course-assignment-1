---
id: 7
type: story
title: "Swagger UI forgets the token when the page reloads"
parent: epic-foundation-and-accounts
covers: [E01-REQ-41, E01-REQ-42, E01-REQ-43, E01-REQ-44, E01-REQ-45]
okrs: [OKR-3]
invariants: [INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [4, 6]
refined: true
hitl: false
risk: low
---

# Swagger UI forgets the token when the page reloads

## Description

Swagger UI keeps the access token only in the memory of the open page, as a real client app would. After a reload the grader clicks Authorize again. Story 1.4 set `persistAuthorization` to true; this story reverses that decision at Amit's request.

## Requirements

- **E01-REQ-41 — Memory only:** The Swagger UI page shall hold an entered token only in the memory of the open page.
- **E01-REQ-42 — Persist off:** The Swagger UI page shall set `persistAuthorization` to false.
- **E01-REQ-43 — Reload asks again:** WHEN a user reloads the Swagger UI page, the page shall show no token until the user clicks Authorize again.
- **E01-REQ-44 — Reload hint:** The OpenAPI description shall tell the user to click Authorize again after a reload.
- **E01-REQ-45 — Docs agree:** The README, DESIGN.md, EXPERIENCE.md and the UX summary shall describe a token that is held only for the open page.
- **Offline page:** The Swagger UI page shall keep `validatorUrl` null and load no external resources.

## Invariants & Boundaries

- Binding invariants: `INV-11` (Docs parity), `INV-12` (Hermetic tests)
- Must not change: API behavior, routes, the token lifetime and the `JWT` and `Bearer` schemes; the other docs tests stay green.
- Boundary: the pair contract does not mention token storage in Swagger UI, so it stays at its current version.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-42 | GET /api-docs/swagger-ui-init.js | Options hold `"persistAuthorization": false` and never `true` | API test |
| E01-REQ-42 | Same script | `"validatorUrl": null` stays | API test |
| E01-REQ-44 | GET /api-docs.json | `info.description` says the token is held only for the open page and to click Authorize again after a reload; it does not say the token is kept | API test |
| E01-REQ-41, E01-REQ-43 | Authorize in a browser, then reload `/api-docs` | The Authorize button shows unlocked; protected calls send no token | Manual check |
| E01-REQ-45 | Search the README and the design files for the old wording | No file says the token survives a reload | Review |

Verify: `npm run dev`, open `/api-docs`, Authorize with a token, reload: the lock is open and Authorize is needed again; `npm test` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- predecessor — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-graders-explore-the-api-in-swagger.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#interaction-primitives
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Amit asked that Swagger UI never keeps the token across reloads: a real app would not store it that way, so the demo must not either. This supersedes the `persistAuthorization` requirement of story 1.4.
- `persistAuthorization: false` is set explicitly, although it is the Swagger UI default, so the intent is visible in the code and in the init script.

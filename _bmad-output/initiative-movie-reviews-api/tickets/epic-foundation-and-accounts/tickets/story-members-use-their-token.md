---
id: 2
type: story
title: "Members use their token on protected routes"
parent: epic-foundation-and-accounts
covers: [E01-REQ-06, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-19]
okrs: [OKR-5]
invariants: [INV-2, INV-6, INV-8]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
after: [1]
refined: true
hitl: false
risk: medium
---

# Members use their token on protected routes

## Description

A logged-in member reads their own profile with the token, and protected or admin-only routes reject missing, bad or insufficient tokens. Delivers the `authenticate` and `authorize` middleware that E02–E04 reuse.

## Requirements

- **E01-REQ-06 — Own profile:** WHEN an authenticated user requests `GET /users/me`, the API shall return 200 with that user's UserDto.
- **E01-REQ-07 — Invalid token:** IF a protected request has a missing, malformed, expired or wrongly signed token, THEN the API shall return 401.
- **E01-REQ-08 — Deleted user token:** IF the token's user no longer exists, THEN the API shall return 401.
- **E01-REQ-09 — Role guard:** IF a user without the admin role calls an admin-only route, THEN the API shall return 403.
- **E01-REQ-19 (OKR-5) — Edge-path tests:** Each protected route in this epic shall have API tests for 401, and for 403 and 400 where they apply.
- **Bearer scheme:** The OpenAPI document shall declare a bearer JWT security scheme used by every protected operation.
- **Owner helper:** The common layer shall provide `assertOwnerOrAdmin`, which throws `ForbiddenError` for a non-owner non-admin actor.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Authenticated writes), `INV-6` (Error shape), `INV-8` (No hash exposure)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-06 | GET /users/me with valid token | 200, UserDto without passwordHash | API test |
| E01-REQ-07 | No header; "Bearer abc"; expired token; wrong secret | 401 UNAUTHORIZED each | API test |
| E01-REQ-08 | Token of a deleted user | 401 | API test |
| E01-REQ-09 | authorize("admin") with user role | 403 FORBIDDEN | Unit test of middleware |
| Owner helper | Actor not owner, not admin / owner / admin | Throws / passes / passes | Unit test |

Verify: In Swagger UI, after Authorize, `GET /users/me` returns the profile; without a token it returns 401; a test admin-only route returns 403 for a normal user.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#interaction-primitives
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-4, AD-5, AD-11)

## Notes

- `authorize` is proven with a unit test; the first real admin-only routes arrive in E04.

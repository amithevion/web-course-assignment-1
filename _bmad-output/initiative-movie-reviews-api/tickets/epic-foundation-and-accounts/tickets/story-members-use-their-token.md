---
id: 2
type: story
title: "Members use their token on protected routes"
parent: epic-foundation-and-accounts
covers: [E01-REQ-06, E01-REQ-19]
okrs: [OKR-5]
invariants: [INV-2, INV-6, INV-8, INV-11]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [1]
refined: true
hitl: false
risk: medium
---

# Members use their token on protected routes

## Description

A logged-in member reads their own profile with the token, every edge path of the token is tested on a real route, and `UserAdmin` gives the partner's admin routes and seed their user data access.

## Requirements

- **E01-REQ-06 — Own profile:** WHEN an authenticated user requests `GET /users/me`, the API shall return 200 with that user's UserDto.
- **E01-REQ-19 (OKR-5) — Edge-path tests:** Each protected route in this epic shall have API tests for 401, and for 403 and 400 where they apply.
- **Role from database:** WHEN `authenticate` accepts a token, the middleware shall take the role from the stored User, not from the token.
- **Bearer scheme:** The OpenAPI registry shall declare a bearer JWT security scheme used by every protected operation.
- **Owner helper:** `assertOwnerOrAdmin` shall throw `ForbiddenError` with the given message for an actor who is neither owner nor admin.
- **UserAdmin:** The users module shall provide `UserAdmin` with the functions and results that pair contract section 3.4 names.
- **UserAdmin missing:** IF `setRole` or `remove` gets an unknown id, THEN `UserAdmin` shall throw `NotFoundError` with "User not found."
- **UserAdmin duplicate:** IF `createUser` gets a registered email, THEN `UserAdmin` shall throw `ConflictError`.
- **Route docs:** WHEN this story registers `GET /users/me`, `defineRoute` shall add its OpenAPI operation with a response example.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Authenticated writes), `INV-6` (Error shape), `INV-8` (No hash exposure), `INV-11` (Docs parity)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-06 | GET /users/me with valid token | 200, UserDto without passwordHash | API test |
| E01-REQ-19 | GET /users/me without token; bad token | 401 each | API test |
| Role from database | Demote an admin in DB, reuse old token on admin-only test route | 403 | API test |
| Owner helper | Actor not owner, not admin / owner / admin | Throws / passes / passes | Unit test |
| UserAdmin | list, setRole, remove, exists, createUser against test DB | Page of UserDto; role saved; user gone; true/false; hashed user | Integration test |
| UserAdmin errors | setRole/remove unknown id; createUser duplicate email | NotFoundError; ConflictError | Integration test |

Verify: `GET /users/me` with the token returns the profile; without a token it returns 401; an admin-only test route returns 403 for a normal user.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#interaction-primitives
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#component-patterns
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-4, AD-5, AD-11, AD-15)
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- The first real admin-only routes are the partner's (Half B). Test-only routes live in `tests/helpers/` and are mounted only in tests.

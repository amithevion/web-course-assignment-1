---
id: 6
type: story
title: "Members stay signed in with refresh tokens and can log out"
parent: epic-foundation-and-accounts
covers: [E01-REQ-33, E01-REQ-34, E01-REQ-35, E01-REQ-36, E01-REQ-37, E01-REQ-38, E01-REQ-39, E01-REQ-40]
okrs: [OKR-5]
invariants: [INV-2, INV-6, INV-7, INV-8, INV-10]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
after: [5]
refined: true
hitl: false
risk: high
---

# Members stay signed in with refresh tokens and can log out

## Description

Login returns an access token and a refresh token; refresh rotates the pair, reuse of an old refresh token locks out all of the user's refresh tokens, and logout invalidates one; register returns the user; passwords use bcrypt; the Authorization header accepts `JWT` and `Bearer`.

## Requirements

- **E01-REQ-33 — Token pair:** WHEN a user logs in, the API shall return an access token and a refresh token.
- **E01-REQ-34 — Stored refresh tokens:** The users model shall store each valid refresh token of a user in an array.
- **E01-REQ-35 — Refresh:** WHEN a client posts a valid refresh token to `POST /auth/refresh`, the API shall rotate it into a new token pair.
- **E01-REQ-36 — Reuse detection:** IF a posted refresh token is not stored for its user, THEN the API shall clear all refresh tokens of that user.
- **E01-REQ-37 — Logout:** WHEN a client posts a valid refresh token to `POST /auth/logout`, the API shall invalidate that refresh token.
- **E01-REQ-38 — Token schemes:** The authenticate middleware shall accept the `JWT` and `Bearer` schemes in the Authorization header.
- **E01-REQ-39 — Register result:** WHEN a visitor registers, the API shall return 201 with the new user and no tokens.
- **E01-REQ-40 — bcrypt:** The users code shall hash passwords with the `bcrypt` package.
- **Token settings:** The config module shall read `TOKEN_SECRET`, `TOKEN_EXPIRATION`, `REFRESH_TOKEN_SECRET` and `REFRESH_TOKEN_EXPIRATION`.
- **Short access token:** The default access-token lifetime shall be 15 minutes and the default refresh-token lifetime 7 days.
- **No token leak:** The API shall exclude stored refresh tokens from every user response.
- **Route docs:** The new auth routes shall have OpenAPI operations with examples.
- **Contract update:** The pair contract shall describe the new AuthResult shape, the token routes and both Authorization schemes.

## Invariants & Boundaries

- Binding invariants: `INV-2`, `INV-6`, `INV-7`, `INV-8`, `INV-10`
- Must not change: the behavior of earlier stories, except where this story's requirements change it; their tests stay green after they are updated to the new shape.
- Boundary: Half B's routers stay empty; this story updates the pair contract so Half B follows the same lecture methods.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-33 | POST /auth/login valid | 200 with `accessToken` and `refreshToken` | API test |
| E01-REQ-35 | POST /auth/refresh with the refresh token | 200 with a new pair; the old refresh token gives 401 next time | API test |
| E01-REQ-36 | Reuse an old refresh token | 401; the newest refresh token also stops working | API test |
| E01-REQ-37 | POST /auth/logout then refresh with the same token | 204 then 401 | API test |
| E01-REQ-38 | `Authorization: JWT <token>` and `Bearer <token>` on GET /users/me | 200 for both; other schemes 401 | API test |
| E01-REQ-39 | POST /auth/register | 201 with the UserDto, no tokens | API test |
| E01-REQ-40 | Read the stored hash | bcrypt hash created by the `bcrypt` package | Integration test |
| Expired access token | TOKEN_EXPIRATION 1s in a test, wait, call GET /users/me | 401 | API test |

Verify: Register, login, call `GET /users/me` with `JWT <accessToken>`, refresh, reuse the old refresh token (401), log out; all as the lectures describe.

## References

- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Lecture 02 A defines refresh-token rotation stored on the user; see `lectures.md`.
- The lecture env names are used: `TOKEN_SECRET`, `TOKEN_EXPIRATION`, `REFRESH_TOKEN_SECRET`, `REFRESH_TOKEN_EXPIRATION`. They replace `JWT_SECRET` and `JWT_EXPIRES_IN`.

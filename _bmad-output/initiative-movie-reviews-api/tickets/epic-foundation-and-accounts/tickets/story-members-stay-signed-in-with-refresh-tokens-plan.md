---
title: 'Members stay signed in with refresh tokens and can log out'
type: feature
ticket: 'story-members-stay-signed-in-with-refresh-tokens'
created: '2026-12-17'
status: in-progress
baseline_revision: '1c8dd3cc463c2a9f94b1da5f964e91e706d94fcd'
route: full
route_source: pinned
risk: high
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-33, E01-REQ-34, E01-REQ-35, E01-REQ-36, E01-REQ-37, E01-REQ-38, E01-REQ-39, E01-REQ-40; OKR-5; INV-2, INV-6, INV-7, INV-8, INV-10

**Problem:** Login returns one long-lived token, register returns a token, `bcryptjs` hashes passwords, and only `Bearer` is read. Lecture 02 A teaches short-lived access tokens with single-use refresh tokens stored on the user, reuse detection, logout, `bcrypt`, and the `JWT` header scheme.

**Approach:** Add `refreshTokens` (hidden) to the user, sign refresh tokens with their own secret and a unique `jti`, rotate with an atomic `$pull`, add `POST /auth/refresh` and `POST /auth/logout`, make register return the user, swap in `bcrypt`, accept `JWT` and `Bearer`, rename the env variables, and update docs, README and the pair contract. Fold in the five story 1.5 review follow-ups.

## Boundaries & Constraints

**Always:** INV-2 (writes need a valid access token; a refresh token is not one), INV-6 (error shape), INV-7 (bcrypt salted hashes), INV-8 (no hash and no stored refresh token in any response), INV-10 (role `user` on register), INV-11 (new routes documented with examples), INV-12 (hermetic tests). Same method as lecture 02 A. `BCRYPT_ROUNDS` stays in config. Voice from EXPERIENCE.md.

**Never:** Touch the reviews routes, controller or service (story 3.3 runs in parallel). Implement Half B routes. Weaken or skip a test. Push or switch branches.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-33 | Login | valid email and password | 200 `{ user, accessToken, refreshToken, expiresIn }`; refresh token stored | wrong credentials 401 |
| E01-REQ-34 | Many devices | login twice, same second | two different refresh tokens (`jti`), both stored | — |
| E01-REQ-35 | Refresh | stored refresh token | 200 `{ accessToken, refreshToken, expiresIn }`; old token removed, new stored | bad, expired or wrong-secret token 401 |
| E01-REQ-35 | Race | same token posted twice at once | exactly one 200, the other 401 | atomic `$pull`, `modifiedCount` checked |
| E01-REQ-36 | Reuse | a signed token that is not stored | 401 and all of that user's refresh tokens cleared | newest token then 401 too |
| E01-REQ-37 | Logout | stored refresh token | 204; the same token then 401 on refresh | invalid token 401 |
| E01-REQ-38 | Schemes | `JWT <t>` and `Bearer <t>` | 200 on `GET /users/me` for both | other scheme, refresh token as access token 401 |
| E01-REQ-39 | Register | valid body | 201 `UserDto`, no tokens, role `user` | duplicate 409 |
| E01-REQ-40 | Hash | stored hash | bcrypt `$2b$` hash from `bcrypt` | — |
| INV-8 | Leak | any user response | no `refreshTokens`, no `passwordHash` | field is `select: false` |
| Expiry | `TOKEN_EXPIRATION` 1s, wait | `GET /users/me` | 401 | refresh token the same with `REFRESH_TOKEN_EXPIRATION` |

</frozen-after-approval>

## Code Map

- `src/config/env.ts` -- `JWT_SECRET`/`JWT_EXPIRES_IN` become `TOKEN_SECRET`, `TOKEN_EXPIRATION` (15m), `REFRESH_TOKEN_SECRET`, `REFRESH_TOKEN_EXPIRATION` (7d); the two secrets must differ.
- `src/models/user_model.ts` -- add `refreshTokens: [String]`, `select: false`.
- `src/services/token_service.ts` -- add `signRefreshToken` (jti), `verifyRefreshToken`; access functions use the new names.
- `src/services/user_service.ts` -- `bcrypt`; `storeRefreshToken`, `consumeRefreshToken` (`$pull`, `modifiedCount`), `clearRefreshTokens`.
- `src/controllers/auth_controller.ts`, `src/routes/auth_routes.ts`, `src/schemas/auth_schemas.ts` -- register returns `UserDto`; login, refresh, logout.
- `src/middleware/auth_middleware.ts` -- `JWT` and `Bearer`. `src/middleware/error_handler.ts` -- Mongoose `ValidationError`/`CastError` to 400.
- `src/contracts/dto.ts` -- `TokenPair`, new `AuthResult`. `src/common/openapi_registry.ts`, `src/docs/openapi-document.ts` -- scheme text, intro.
- `jest.config.ts`, `src/tests/helpers/` -- `maxWorkers: 1`, `NODE_ENV` forced; `factories.ts` uses `bcrypt`.
- `.testenv`, `.env.example`, `README.md`, pair contract (4.1), EXPERIENCE.md, story 1.5 file, `src/tests/unit/readme-map.test.ts`, `layering.test.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Jest: `maxWorkers: 1`; `NODE_ENV=test` forced in setup file and global setup (follow-ups 1, 2)
- [ ] Error handler maps Mongoose `ValidationError` and `CastError` to 400 (follow-up 3)
- [ ] Story 1.5 wording and layering test agree (follow-up 4)
- [ ] `bcrypt` replaces `bcryptjs`
- [ ] Config and env files use the four token variables
- [ ] User model, token service, auth controller and routes: login pair, refresh, logout, register user
- [ ] `authenticate` reads `JWT` and `Bearer`
- [ ] Swagger: examples for the new routes, scheme description
- [ ] README (demo script, routes, env, pair split, stale lines) and pair contract 4.1 (follow-up 5)

**Acceptance Criteria:**
- E01-REQ-33..40 as in the matrix; the story's Verify walk works end to end.
- INV-11: docs-parity and examples tests pass with 14 Half A routes and 8 Half B routes.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npx prettier --check .` exit 0; `npx jest` alone passes; `NODE_ENV=production npx jest` passes.

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

- Rotation: `UserModel.updateOne({ _id, refreshTokens: token }, { $pull: { refreshTokens: token } })`. `modifiedCount === 1` means this caller consumed the token. Otherwise the token is reuse: `$set: { refreshTokens: [] }` and 401. Two simultaneous refreshes cannot both modify.
- Distinct secrets mean an access token never passes as a refresh token or the other way round.
- Logout: bad or expired token 401; a signed token that is no longer stored answers 204 and clears nothing (nothing to invalidate).

## Verification

**Commands:**
- `npm run lint && npm run typecheck && npm test && npm run test:coverage && npx prettier --check .` -- expected: exit 0
- `npx jest` and `NODE_ENV=production npx jest` -- expected: pass
- `npm run build && node -e "require('bcrypt')"` -- expected: exit 0

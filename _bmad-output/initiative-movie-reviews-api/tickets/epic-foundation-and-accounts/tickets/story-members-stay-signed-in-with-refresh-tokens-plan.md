---
title: 'Members stay signed in with refresh tokens and can log out'
type: feature
ticket: 'story-members-stay-signed-in-with-refresh-tokens'
created: '2026-12-17'
status: built
baseline_revision: '1c8dd3cc463c2a9f94b1da5f964e91e706d94fcd'
route: full
route_source: pinned
risk: high
review: quick
review_source: pinned
lenses_ran: [self-review]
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
- [x] Jest: `maxWorkers: 1`; `NODE_ENV=test` forced in setup file and global setup (follow-ups 1, 2)
- [x] Error handler maps Mongoose `ValidationError` and `CastError` to 400 (follow-up 3)
- [x] Story 1.5 wording and layering test agree (follow-up 4)
- [x] `bcrypt` replaces `bcryptjs`
- [x] Config and env files use the four token variables
- [x] User model, token service, auth controller and routes: login pair, refresh, logout, register user
- [x] `authenticate` reads `JWT` and `Bearer`
- [x] Swagger: examples for the new routes, scheme description
- [x] README (demo script, routes, env, pair split, stale lines) and pair contract 4.1 (follow-up 5)

**Acceptance Criteria:**
- E01-REQ-33..40 as in the matrix; the story's Verify walk works end to end.
- INV-11: docs-parity and examples tests pass with 14 Half A routes and 8 Half B routes.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npx prettier --check .` exit 0; `npx jest` alone passes; `NODE_ENV=production npx jest` passes.

## Implementation Notes

Decisions made without the user (the run was non-interactive, no subagents):

- Login keeps `user` and `expiresIn` beside the two tokens (`AuthResult = TokenPair + user`); refresh returns the `TokenPair`. The old `token` field is gone. `expiresIn` is the access token's lifetime.
- `REFRESH_TOKEN_SECRET` must differ from `TOKEN_SECRET` (config check), so a refresh token cannot pass as an access token or the reverse. `.testenv` holds two `openssl rand -hex 64` values; `.env.example` holds placeholders.
- Refresh tokens are stored as the signed string (lecture), not hashed. They sit in `refreshTokens` with `select: false`; `toUserDto` copies named fields; tests cover login, refresh, `GET /users/me`, `UsersController` and a plain `BaseController` on the users model.
- Logout (changed in improvement round 1): invalid or expired token 401; a validly signed token that is not stored is treated as reuse, as in refresh: all of the user's refresh tokens are cleared and the answer is 401 (it first answered 204 and cleared nothing). Refresh with a signed token that is not stored clears all of the user's tokens and answers 401 "Your session has expired. Log in again."
- `$push`, `$pull` and the clear use `timestamps: false`, so `updatedAt` does not move on every login.
- Rotation (changed in improvement round 1) is one atomic `findOneAndUpdate` that swaps the posted token for a pre-signed next one and returns the role; it first was `$pull` then `$push` (two writes). Since improvement round 2 the swap is a pipeline update (`updatePipeline: true`) that removes the old token and appends the new one at the end, keeping the cap of 10. `consumeRefreshToken` stays for logout.
- Expiry tests set `config.TOKEN_EXPIRATION` or `config.REFRESH_TOKEN_EXPIRATION` to `1s` for one login and wait 2.1 s; the `config` object is mutable and restored in `finally`.
- The Swagger scheme stays `bearerAuth`; its text and the intro say that `JWT <token>` works too (Swagger UI itself sends `Bearer`).
- Mongoose error mapping: required, enum, length and range failures get plain messages ("size is out of range."); a custom validator keeps its own text, and one with none (Mongoose's raw "Validator failed for path ...") gets "<path> is invalid." (improvement round 1); `_id` shows as `id`.
- Jest: `maxWorkers: 1` plus a `setupFiles` entry and the global setup both force `NODE_ENV=test`; verified with `NODE_ENV=production npx jest`.
- `bcrypt` 6.0.0 installs from prebuilt binaries (linux-x64 found), loads under Jest and in the `tsc` CommonJS build, and ran in a real `node dist/server.js` smoke run (register, login, `JWT` scheme, refresh, reuse, logout, `/api-docs.json`).
- Edited planning docs for the contract: pair contract 4.1, arch spine AD-4 and AD-12, EXPERIENCE.md and the UX system summary. Ticket files (story, epic) were not edited except the story 1.5 requirement wording the follow-up asked for.

## Plan Change Log

## Review Triage Log

No review subagent was available, so the quick lens was a self-review of the diff against the plan. No high or medium findings. low, kept as is: (1) expired refresh tokens stay in the array until used (deferred, needs a product decision for a cap); (2) the clear-versus-push order in a same-token race is not fixed, and both outcomes are safe (deferred); (3) `POST /auth/refresh` and `logout` have no rate limit, which the assignment does not ask for.

## Design Notes

- Rotation: `UserModel.findOneAndUpdate({ _id, refreshTokens: old }, [pipeline: $filter out old, $concatArrays [next], $slice -10], { updatePipeline: true, projection: { role: 1 }, timestamps: false })` (improvement round 2; it first used the positional `$`, which kept a refreshed device in its first-login slot). A result means this caller swapped the token. A null result is reuse: `$set: { refreshTokens: [] }` and 401. Two simultaneous refreshes cannot both match; the losers clear after the winner wrote, so the stored array ends empty.
- Distinct secrets mean an access token never passes as a refresh token or the other way round.
- Logout: bad or expired token 401; a signed token that is no longer stored is reuse: clear all of the user's tokens and answer 401 (improvement round 1; it first answered 204).

## Verification

**Commands:**
- `npm run lint && npm run typecheck && npm test && npm run test:coverage && npx prettier --check .` -- expected: exit 0
- `npx jest` and `NODE_ENV=production npx jest` -- expected: pass
- `npm run build && node -e "require('bcrypt')"` -- expected: exit 0

## Improvement round 1

Fixes after code review. Commits are on `a/refresh-tokens` after the merge of `main` (story 3.3, contract 4.0.1; the merged contract is 4.1 with both changelog entries and PUT everywhere).

| # | Finding | Severity | Fix | Where |
|---|---------|----------|-----|-------|
| 1 | Logout answered 204 for a signed token that is not stored, so a replayed token went unnoticed | blocking | Treated as reuse as in refresh: all of the user's refresh tokens cleared, 401 with the session-expired message; route text, contract 3.7, README and these notes say so | `auth_controller.ts`, `auth_routes.ts`, `auth-logout.test.ts`, `auth-controller.test.ts` |
| 2 | Rotation was two writes (`$pull`, then `$push`) and a separate role read | blocking | Next token signed first, then one `findOneAndUpdate` with `refreshTokens.$` that also returns the role; null is reuse. Race tests pin the end state: N same-token refreshes give one 200 and N-1 401s and the stored array ends empty (a loser clears only after the winner wrote); a replay racing the legitimate refresh also ends empty | `user_service.ts` (`rotateRefreshToken`), `auth_controller.ts`, `auth-refresh.test.ts`, `refresh-token-store.test.ts` |
| 3 | The refresh token array grew without a bound | non-blocking | Login drops expired tokens and `$push` with `$each` and `$slice: -10` keeps the newest 10; rotation drops expired tokens; README and contract say so | `user_service.ts`, `token_service.ts` (`isExpiredToken`), tests above |
| 4 | Refresh test accepted "400 or 401" | non-blocking | Empty string must be 400 `VALIDATION_ERROR`, garbage 401 `UNAUTHORIZED` | `auth-refresh.test.ts` |
| 5 | `validatorMessage` could return Mongoose raw text with the value | non-blocking | Falls back to "<path> is invalid." unless the validator has a message of its own | `error_handler.ts`, `mongoose-errors.test.ts` |
| 6 | Swagger mockup showed the three update routes as teal PATCH | non-blocking | PUT in Swagger's orange `#fca130` | `mockups/swagger-docs.html` |

The two refresh-token entries of `deferred-work.md` are marked resolved. Not changed: the story's frozen I/O matrix still says logout of a stored token gives 204 (still true); a reuse that races a legitimate refresh also signs the legitimate client out, which is the lecture's reuse rule.

## Improvement round 2

Fixes after the second code review.

| # | Finding | Severity | Fix | Where |
|---|---------|----------|-----|-------|
| 1 | Rotation replaced the old token in its array slot, so a device that kept refreshing kept the position of its first login; the `$slice: -10` cap on login then dropped that device although it refreshed a minute ago, and its next refresh took the reuse path and signed out every device. README and contract 3.7 said "signs the oldest one out", which was wrong | blocking | Rotation is still one atomic `findOneAndUpdate` filtered on `{ _id, refreshTokens: old }` (null is reuse), but the update is an aggregation pipeline (`updatePipeline: true`, Mongoose 9): `$filter` removes the old token, `$concatArrays` appends the new one at the end, `$slice: -10` keeps the cap; `$literal` stops a token that starts with `$` being read as a field path. The cap now drops the least recently issued or rotated token; README and contract 3.7 say so, and say that the dropped device's next refresh is treated as reuse and signs out all devices (the lecture's reuse rule; accepted behaviour) | `user_service.ts` (`rotateRefreshToken`), `README.md`, contract 3.7, `refresh-token-store.test.ts`, `auth-refresh.test.ts` |
| 2 | Expired-token pruning ran after the swap; if it threw, the client got a 500 after its token was already rotated and its next refresh locked out every device | non-blocking | The prune cannot move into the pipeline (Mongo cannot decode a JWT), so it is best effort: `dropExpiredRefreshTokens` catches, logs with `console.error` and never fails the request (also on login) | `user_service.ts`, tests: failing prune does not fail the rotation or the refresh |
| 3 | A token verified just before its expiry could be pruned by a concurrent login's cleanup, causing a lockout | non-blocking | Pruning only removes tokens that expired more than `EXPIRED_TOKEN_GRACE_SECONDS` (60) ago; `isExpiredToken(token, graceSeconds = 0)` takes the grace. Tests that stored a token expired 60 s ago now use 120 s. A token already expired when verified is refused anyway, so the grace only protects the verify-to-write window | `token_service.ts`, `user_service.ts`, `token-service.test.ts`, `refresh-token-store.test.ts`, `auth-refresh.test.ts` |

Test changes: `rotateRefreshToken` now expects `['a', 'c', 'b2']` (new token last) where it expected `['a', 'b2', 'c']`; that is the intended behaviour change, not a weaker test. New tests: new token is last after rotation, a first-login device that refreshed survives the eleventh login and the least recently issued one is dropped and its refresh signs out all devices, rotation respects the cap, a `$`-prefixed token, a failing prune, the grace period, and the stored array asserted after the unstored-token reuse test.

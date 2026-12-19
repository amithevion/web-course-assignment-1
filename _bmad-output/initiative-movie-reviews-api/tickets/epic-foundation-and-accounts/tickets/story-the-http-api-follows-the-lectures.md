---
id: 11
type: story
title: "The HTTP API follows the lectures"
parent: epic-foundation-and-accounts
covers: [E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115, E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124, E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128, E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136, E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141, E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148, E01-REQ-149, E01-REQ-150, E01-REQ-151, E01-REQ-152, E01-REQ-153, E01-REQ-154, E01-REQ-155]
okrs: [OKR-2, OKR-3, OKR-5]
invariants: [INV-2, INV-6, INV-8, INV-9, INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [10]
refined: true
hitl: false
risk: high
---

# The HTTP API follows the lectures

## Description

The API batch of the lecture-conformance work (`lectures-checklist.md`, section 3 rows H1 to H21 and HB1 to HB6, section 4 "Batch API"). Amit chose to match the slides fully, so the HTTP API changes on purpose: no `/api/v1` prefix and mounts `/auth`, `/reviews`, `/users`, `/movies` with relative paths; `GET /` answers; `/auth/refreshToken` takes the refresh token from `Authorization: JWT <token>`; login, refresh, logout and `authenticate` follow slides 02A s27 to s43 and s60 (`findById`, `includes`, `indexOf` and `splice`, `save()`) with the statuses and tokens the slides show (`_id` claims, 401 without a token, 403 for a bad one); every handler catches and answers through `sendError` as `{ status: 'fail', message }`; responses are the stored documents and lists are plain arrays; reviews are created and listed through `/reviews` and `?movie=`/`?user=`; Swagger and the new root `request.rest` describe the new API; the pair contract moves to version 5.0 with Half B's spec rows updated.

## Requirements

- **E01-REQ-112 — Mounts:** The app shall mount `indexRouter` at `/`, then `authRoute`, `reviewRoute`, `userRoute` and `movieRoute` at `/auth`, `/reviews`, `/users` and `/movies`.
- **E01-REQ-113 — No prefix:** The API shall serve `/health`, `/api-docs` and `/api-docs.json` at the root and no path under `/api/v1`.
- **E01-REQ-114 — Index route:** WHEN a client calls `GET /`, the API shall answer 200 with the text `Movie Reviews API`.
- **E01-REQ-115 — Relative paths:** Each route file shall declare its paths relative to its mount, such as `/register`, `/refreshToken`, `/`, `/:id` and `/me`.
- **E01-REQ-116 — Review routes:** The API shall answer `POST /reviews`, `GET /reviews`, `GET /reviews/:id`, `PUT /reviews/:id` and `DELETE /reviews/:id`.
- **E01-REQ-117 — Old review paths gone:** The API shall not answer `/movies/:movieId/reviews` or `/users/me/reviews`.
- **E01-REQ-118 — Review filters:** WHEN a client calls `GET /reviews?movie=<id>` or `?user=<id>`, the API shall answer 200 with a plain array, newest first.
- **E01-REQ-119 — Unknown movie filter:** IF the movie in `?movie=` does not exist, THEN the API shall answer 404.
- **E01-REQ-120 — Review create:** WHEN a member posts `{ movie, rating, text }` to `POST /reviews`, the API shall answer 201 with the saved review document.
- **E01-REQ-121 — Author from token:** The API shall take the `user` of a new review from the token, never from the body.
- **E01-REQ-122 — Documents as stored:** The API shall send stored documents as they are, with `_id`, `__v` and id references as strings.
- **E01-REQ-123 — No secrets:** The API shall never send the `password` or `refresh_tokens` of a user.
- **E01-REQ-124 — Plain lists:** WHEN a route answers a list, the API shall send a plain JSON array without paging parameters.
- **E01-REQ-125 — Register:** WHEN a visitor posts a valid `{ name, email, password }` to `POST /auth/register`, the API shall answer 200 with the saved user document.
- **E01-REQ-126 — Duplicate email:** IF the email is already registered, THEN `POST /auth/register` shall answer 400 `{ status: 'fail', message }`.
- **E01-REQ-127 — Login:** WHEN the email and password match, `POST /auth/login` shall answer 200 `{ accessToken, refreshToken }`.
- **E01-REQ-128 — Login failure:** IF the email or password does not match, THEN `POST /auth/login` shall answer 400 with the message `bad email or password`.
- **E01-REQ-129 — Refresh:** WHEN a client posts to `POST /auth/refreshToken` with `Authorization: JWT <refreshToken>`, the API shall answer 200 `{ accessToken, refreshToken }`.
- **E01-REQ-130 — Refresh replaces in place:** WHEN a refresh succeeds, the API shall replace the stored token at its own position with the new one.
- **E01-REQ-131 — Refresh failure:** IF the refresh token is missing, invalid, expired or not stored, THEN `POST /auth/refreshToken` shall answer 400 `{ status: 'fail', message }`.
- **E01-REQ-132 — Logout:** WHEN a client posts to `POST /auth/logout` with `Authorization: JWT <refreshToken>`, the API shall remove that token and answer 200 with an empty body.
- **E01-REQ-133 — Logout failure:** IF the logout token is missing, invalid, expired or not stored, THEN `POST /auth/logout` shall answer 403.
- **E01-REQ-134 — Reuse locks out:** IF a validly signed refresh token that is not stored reaches refresh or logout, THEN the API shall clear every refresh token of that user.
- **E01-REQ-135 — Single use under races:** WHEN two requests send the same refresh token at once, the API shall let at most one of them rotate it.
- **E01-REQ-136 — Token cap:** The API shall keep at most 10 refresh tokens per user and drop the expired ones before it saves; past 10, it shall drop the tokens with the oldest `iat`, not the first array entries.
- **E01-REQ-137 — Token claims:** The access and refresh tokens shall carry `{ _id }` and no other user claim.
- **E01-REQ-138 — Token from header:** The `getTokenFromRequest` function shall return the second word of the `authorization` header.
- **E01-REQ-139 — No token:** IF a protected route gets no token, THEN `authenticate` shall answer 401 with the text `Unauthorized`.
- **E01-REQ-140 — Bad token:** IF the token is invalid, expired or belongs to a deleted user, THEN `authenticate` shall answer 403 with the error text.
- **E01-REQ-141 — Request user:** WHEN the token is valid, `authenticate` shall set `req.user = { _id, role }` from the database.
- **E01-REQ-142 — sendError:** The `sendError(res, message, status = 400)` function in `src/common/send_error.ts` shall answer `{ status: 'fail', message }`.
- **E01-REQ-143 — Handlers catch:** Each handler shall catch its own errors and answer through `sendError`.
- **E01-REQ-144 — Last resort:** The `errorHandler` and `notFound` functions shall answer in the `sendError` shape with 400, 404 or 500.
- **E01-REQ-145 — No AppError:** The project shall hold no `AppError` class.
- **E01-REQ-146 — Statuses:** The API shall answer 400 for a duplicate, 403 for a non-owner, 404 for a missing resource and 204 for a delete.
- **E01-REQ-147 — Validate writes back:** WHEN `validate` accepts a request, it shall write the parsed values to `req.params`, `req.query` and `req.body`.
- **E01-REQ-148 — Validate rejects:** IF `validate` rejects a request, THEN it shall answer 400 through `sendError` before any write.
- **E01-REQ-149 — Optimistic concurrency:** The `User` schema shall use `optimisticConcurrency` so that a concurrent save fails with a version error.
- **E01-REQ-150 — Swagger server and paths:** The OpenAPI document shall use the server URL `/` and list exactly the routes above with their bodies, statuses and examples.
- **E01-REQ-151 — Swagger security:** The OpenAPI document shall define a `JWT` security scheme for access tokens and a `RefreshJWT` scheme for refresh and logout.
- **E01-REQ-152 — Request file:** The repository shall hold a root `request.rest` with one `###` block per route.
- **E01-REQ-153 — Docs agree:** The README, `lectures.md` and the checklist shall describe this API.
- **E01-REQ-154 — Pair contract:** The pair contract shall be version 5.0 with Half B's spec rows HB1 to HB6.
- **E01-REQ-155 — Route-fact test:** WHEN the route-agreement helper reads a line holding `authorize('admin')`, it shall report the admin fact.

## Invariants & Boundaries

- Binding invariants: `INV-2` (a create, update or delete without a valid token is rejected: no token is now 401 and a bad or expired token 403, as the slides show), `INV-6` (one error shape: now `{ status: 'fail', message }`), `INV-8` (no password hash or refresh token in any response), `INV-9` (validate before any write), `INV-11` (the OpenAPI document and the routes agree), `INV-12` (tests use the local MongoDB at `MONGO_URI`).
- Security guarantees of story 1.6 stay: a refresh token works once, reuse of a token that was stored and rotated clears all the user's tokens, logout invalidates one token, the cap is 10. The slides' `findById` and `save()` steps lose the old atomic pipeline, so the `User` schema turns on `optimisticConcurrency` and a save that fails with a version error runs again on the fresh document; the existing race tests keep their guarantee.
- Supersedes: the story 1.1 to 1.10 wording of paths with `/api/v1`, the `UserDto`, `ReviewDto`, `Page` and `AuthResult` shapes, the `{ error: { code, message } }` error body, status 409 for duplicates (INV-4 reads 400), 401 for a bad token (INV-2 reads: 401 without a token, 403 for a bad one) and `expiresIn` in token responses.
- Boundary: the test restructure (flat `<resource>.test.ts`, `test(` not `it(`, no `beforeEach` clean, helpers removed) is the next batch; this story only updates the existing tests to the new API and keeps their layout and style. Half B's movie and admin user routes are not built here; only their spec (HB1 to HB6) is.
- Kept additions (checklist KEEP rows): zod validation in the route lines, `authorize`, a role lookup after the token check, the 10-token cap, Swagger, `helmet`, `morgan`, `/health` and `GET /users/me`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-112, E01-REQ-113, E01-REQ-114, E01-REQ-115 | Call `GET /`, `GET /health`, `GET /api/v1/health`; read the route files and `app.ts` | 200 `Movie Reviews API`; 200 health JSON; 404; relative paths and the mounts as listed | API and unit tests |
| E01-REQ-116, E01-REQ-117, E01-REQ-118, E01-REQ-119, E01-REQ-120, E01-REQ-121, E01-REQ-122, E01-REQ-123, E01-REQ-124 | Create, list by `movie` and `user`, get, update and delete a review; call the old paths | Documents with `_id` and `__v`, plain arrays, 201 on create, 404 for an unknown movie, old paths 404 | API tests |
| E01-REQ-125, E01-REQ-126, E01-REQ-127, E01-REQ-128 | Register, register twice, log in with good and bad credentials | 200 with the document, 400 `user already registered`, 200 `{ accessToken, refreshToken }`, 400 `bad email or password` | API tests |
| E01-REQ-129, E01-REQ-130, E01-REQ-131, E01-REQ-132, E01-REQ-133, E01-REQ-134, E01-REQ-135, E01-REQ-136 | Refresh and log out with the header token; reuse a token; two refreshes at once; 11 logins | New pair and the old token dead; 400 and 403 failures; reuse clears all tokens; one concurrent refresh wins; 10 tokens kept | API and integration tests |
| E01-REQ-137, E01-REQ-138, E01-REQ-139, E01-REQ-140, E01-REQ-141 | Sign and verify tokens; call a protected route with no, bad, expired, deleted-user and good tokens | `_id` claims; 401 `Unauthorized`; 403 with the error text; `req.user = { _id, role }` | Unit and API tests |
| E01-REQ-142, E01-REQ-143, E01-REQ-144, E01-REQ-145, E01-REQ-146, E01-REQ-147, E01-REQ-148 | `sendError`; a bad JSON body; an unknown route; invalid input; duplicates; a caller who is not the owner | `{ status: 'fail', message }` with 400, 404, 400, 400, 400 and 403; no `AppError` | Unit and API tests |
| E01-REQ-149 | Read the `User` schema; send two refreshes with one token | `optimisticConcurrency` is on; one request rotates, the other is refused | Unit and API tests |
| E01-REQ-150, E01-REQ-151 | `GET /api-docs.json` | Server `/`, the new paths, the `JWT` and `RefreshJWT` schemes, examples; the docs-parity test passes | API and unit tests |
| E01-REQ-152, E01-REQ-153, E01-REQ-154 | Read `request.rest`, README, `lectures.md`, checklist and pair contract | One block per route; the API described; version 5.0 with HB1 to HB6 | Unit test, review |
| E01-REQ-155 | Feed the helper a line holding `authorize('admin')` | The admin fact is reported | Unit test |

Verify: `npm ci && npm run lint && npm run typecheck && npm test` passes with a local MongoDB running; `npx tsc` emits `dist/src/server.js`; `npx prettier --check .` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- predecessor — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-route-files-and-swagger-registration-follow-the-lectures.md
- source — _bmad-output/initiative-movie-reviews-api/lectures-checklist.md, sections 3 and 4, Batch API
- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-19 — Amit chose "Yes, match the slides fully" for the HTTP API. This story is the API batch of `lectures-checklist.md` (rows F2, A6, R3, R4, R5, R8, R10, R11, C4, C10, C11, C12, C14, U1 to U9, E1, E2, E4 to E10, D2 and the Half B rows HB1 to HB6).

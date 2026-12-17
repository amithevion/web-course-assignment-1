---
title: 'Members use their token on protected routes'
type: feature
ticket: 'story-members-use-their-token'
created: '2026-12-17'
status: built
baseline_revision: '8ccfc464af7a8608446999dde743926e3386829f'
route: full
route_source: pinned
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-06, E01-REQ-19; INV-2, INV-6, INV-8, INV-11; OKR-5

**Problem:** Members cannot read their own profile, the token edge paths have no test on a real route, and the partner's admin routes and seed have no user data access.

**Approach:** Add `GET /users/me` through `defineRoute`, add `UserAdmin` in `src/modules/users/user-admin.ts` per pair contract 3.4, and prove the token rules (role from the database, bearer scheme, owner helper) with tests.

## Boundaries & Constraints

**Always:** INV-2 (protected routes need a valid token), INV-6 (ErrorResponse shape), INV-8 (no `passwordHash` in any response or `UserDto`), INV-11 (route documented with examples via `defineRoute`). Pair contract wins on paths and names. Role comes from the stored User on every request. ESM `.js` import suffixes.

**Never:** Touch the reviews module (story 3.1), `src/app.ts`, `src/contracts/*`, Half B folders. No `GET /users/me/reviews` (story 3.2). No admin routes (Half B). No README (story 1.3).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-06, INV-8 | Own profile | GET /users/me, valid token | 200 UserDto of the caller, no `passwordHash` | No error expected |
| E01-REQ-19, INV-2 | No or bad token | No header; "Bearer abc"; expired | 401 UNAUTHORIZED | UnauthorizedError |
| E01-REQ-19 | Deleted user | Valid token, user removed from DB | 401 | UnauthorizedError |
| Role from database | Demoted admin | Admin token, role set to user in DB, admin-only test route | 403 | ForbiddenError |
| Bearer scheme | Docs | openApiRegistry after app build | Security scheme `bearerAuth` (http bearer JWT); `/users/me` uses it, with 200 and 401 examples | — |
| Owner helper | Owner / admin / other | assertOwnerOrAdmin | passes / passes / throws ForbiddenError(message) | ForbiddenError |
| UserAdmin | list, setRole, remove, exists, createUser | Test DB | Page of UserDto; role saved; user gone; true or false; bcrypt-hashed user | — |
| UserAdmin errors | Unknown or malformed id; duplicate email | setRole, remove; createUser | NotFoundError "User not found."; ConflictError | NotFoundError, ConflictError |

</frozen-after-approval>

## Code Map

- `src/common/middleware/authenticate.ts`, `src/common/auth/{token,user-lookup,assert-owner-or-admin}.ts` -- already read the role from the DB and implement the owner helper; reuse, add tests only.
- `src/common/openapi/registry.ts` -- already registers `bearerAuth`; `defineRoute` adds `security` for non-public routes.
- `src/modules/users/{user.repository,user.service,user.mapper,user.model}.ts` -- extend with `findById`, `list`, `updateRole`, `remove`, `exists`; mapper copies fields one by one (INV-8).
- `src/modules/users/users.routes.ts` -- empty router, mounted at `/api/v1` by `app.ts`; fill it.
- `src/modules/auth/auth.routes.ts` -- shows the controller/`defineRoute` pattern; do not edit.
- `src/common/http/paging.ts` -- `Paging`, `toPage`. `tests/helpers/*` -- `createUser`, `api`, `setupTestDb`.
- `tests/unit/user-service.test.ts` -- fake `UserRepository` must gain the new methods.

## Tasks & Acceptance

**Execution:**
- [x] `tests/integration/user-repository.test.ts`, `src/modules/users/user.repository.ts` -- add `findById`, `list(skip, limit)`, `updateRole`, `remove`, `exists`; unknown or malformed id gives null or false -- UserAdmin
- [x] `tests/integration/user-admin.test.ts`, `src/modules/users/user-admin.ts` -- `UserAdmin` and shared `userService` per contract 3.4 -- UserAdmin rows
- [x] `tests/unit/user-service.test.ts`, `src/modules/users/user.service.ts` -- `getById`, fake repository update -- E01-REQ-06
- [x] `tests/api/users-me.test.ts`, `src/modules/users/{users.schemas,users.controller,users.routes}.ts` -- `GET /users/me` via `defineRoute`, 200 and 401 documented -- E01-REQ-06, E01-REQ-19, INV-11
- [x] `tests/api/auth-middleware.test.ts`, `tests/unit/route-docs.test.ts` -- demoted-admin 403, bearer scheme and `/users/me` docs checks -- Role from database, Bearer scheme

**Acceptance Criteria:**
- E01-REQ-06: WHEN an authenticated user requests `GET /users/me`, the API shall return 200 with their UserDto and no `passwordHash`.
- E01-REQ-19: WHEN `GET /users/me` has no token or a bad token, the API shall return 401 in the ErrorResponse shape.
- UserAdmin: WHEN `setRole` or `remove` gets an unknown id, `UserAdmin` shall throw NotFoundError "User not found."; WHEN `createUser` gets a registered email, it shall throw ConflictError.

## Implementation Notes

Built directly (no subagents), tests alongside code. Decisions:

- Role from the database, bearer scheme and `assertOwnerOrAdmin` already existed from story 1.1; this story added the missing tests (demoted admin gets 403, security scheme in the generated document, `/users/me` docs).
- Repository gained `PublicUserRecord` (no hash) and `findById`, `list`, `updateRole`, `remove`, `exists`; the mapper takes `PublicUserRecord`. Malformed ids are treated as unknown (null, false or NotFoundError), never a CastError.
- `UserAdmin` is exported from `src/modules/users/user-admin.ts` (contract path). The shared `userService`, `usersController` and `userAdmin` are built in `src/modules/users/index.ts`; `users.routes.ts` imports only the controller from it (see Improvement round 1). `list(paging)` takes the `Paging` object from `parsePaging`, oldest first.
- `GET /users/me` has only 200 and 401 documented; 400 and 403 do not apply. A user deleted between `authenticate` and the handler gets 404 "User not found." (unit-tested).
- No edits to `src/app.ts` or contracts. The auth composition root reuses the users module `userService` (changed in Improvement round 1).

## Plan Change Log

## Review Triage Log

Quick review, inline (no subagents), pass 1 over the diff since baseline.

| Verdict | Route | Finding and evidence |
|---|---|---|
| low | fix later | Two `createUserService` instances (auth and users) each hash a decoy at import. Rejected in the first pass; fixed in Improvement round 1 (one instance). |
| low | reject | `list` sorted by `createdAt` has no index; users are few and Half B pages through it. Adding an index changes the model for no reported harm. |
| false | reject | "`remove` leaves the user's reviews." Contract 3.4 says `remove` deletes only the user document; cascade is `ReviewCascade`, called by Half B. |

## Design Notes

- `list` sorts by `createdAt` then `_id` ascending, so pages are stable. Malformed ids count as unknown (404 / false), never a CastError.
- One `userService` (from `config.BCRYPT_ROUNDS`), built in `src/modules/users/index.ts`, serves the users controller, `UserAdmin` and the auth module.
- 400 does not apply to `GET /users/me` (no input); 403 does not apply (any role).

## Verification

**Commands:**
- `npm run lint` -- expected: exit 0
- `npm run typecheck` -- expected: exit 0
- `npm test` -- expected: all pass
- `npm run test:coverage` -- expected: exit 0, line coverage printed

## Improvement round 1

Code review of story 1.2 found these; each is fixed with a test written first. Rebased onto the improved `a/register-login` (composition root in `src/modules/auth/index.ts`, `password-rules.ts`, `createUser` byte guard, layering test). One conflict, in `tests/unit/user-service.test.ts` imports: kept both sides (`ValidationError` from the base, `PublicUserRecord` from this branch).

| Finding | Fix |
|---|---|
| AD-1 (blocking): `users.routes.ts` imported `userService` from `user-admin.ts`, which built the singleton; the controller imported `USER_NOT_FOUND_MESSAGE` from `user-admin.ts` | New `src/modules/users/index.ts` composition root builds `userService`, `usersController` and `userAdmin`; `users.routes.ts` imports only the controller from it. `USER_NOT_FOUND_MESSAGE` moved to `users.messages.ts`. The `UserAdmin` interface and `createUserAdmin` moved to `user-admin.factory.ts`, and `user-admin.ts` re-exports them with `userAdmin`, so the contract path still works and the graph has no cycle (a `user-admin.ts` that both defined the factory and re-exported the instance from `index.ts` would be a cycle). |
| Layering test did not cover `user-admin` imports | `module-layering.test.ts` now lets a route import only `./index.js`, `./*.schemas.js` and `common/` or `contracts/`; composition roots must not import routes; the user service is built in one place; `src/` has no import cycle (verified by planting a cycle). |
| Auth built its own `userService` (two decoy hashes) | `src/modules/auth/index.ts` takes `userService` from `src/modules/users/index.ts`. |
| `updateRole` skipped schema validators | `runValidators: true`. Test: role `root` is rejected and the stored role stays `user`. |
| List-order tests passed without the `.sort()` | Repository and `UserAdmin` tests insert users newest first with explicit `createdAt`, plus equal-date ties; both fail with the sort removed. `createUser` test helper takes `createdAt`. |
| `UserAdmin.list` trusted the caller's `skip` | Offset is `(page - 1) * limit`. Test passes `skip: 0` with page 2. |
| `users-me` "token returned by register" did not check register | Asserts 201 before using the token. |
| `UserAdmin.createUser` and the 72-byte guard | Password policy unchanged; it goes through `userService.createUser`, which has the byte guard. Test: 73-byte password throws `ValidationError` and stores nothing. |

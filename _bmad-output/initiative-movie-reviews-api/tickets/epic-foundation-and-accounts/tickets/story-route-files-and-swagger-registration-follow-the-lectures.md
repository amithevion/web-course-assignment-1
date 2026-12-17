---
id: 10
type: story
title: "Route files and Swagger registration follow the lectures"
parent: epic-foundation-and-accounts
covers: [E01-REQ-93, E01-REQ-94, E01-REQ-95, E01-REQ-96, E01-REQ-97, E01-REQ-98, E01-REQ-99, E01-REQ-100, E01-REQ-101, E01-REQ-102, E01-REQ-103, E01-REQ-104, E01-REQ-105, E01-REQ-106, E01-REQ-107, E01-REQ-108, E01-REQ-109, E01-REQ-110, E01-REQ-111]
okrs: [OKR-2, OKR-3, OKR-4]
invariants: [INV-2, INV-9, INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [9]
refined: true
hitl: false
risk: medium
---

# Route files and Swagger registration follow the lectures

## Description

Batch 3 of the lecture-conformance work (`lectures-checklist.md`, section 4). The route files take the lecture names and form: `<resource>_route.ts`, `const router = express.Router()`, `export = router`, and one direct `router.<verb>(path, [authenticate,] controller.method.bind(controller))` line per route. The `defineRoute` helper, which built the Express route and the OpenAPI operation together, gives way to `registerDoc`, which registers only the OpenAPI operation (Swagger is a kept addition). The unused `admin_routes.ts` goes, `movie_route.ts` stays an empty router for Half B, and `src/routes/index.ts` is written but not mounted. No HTTP behavior changes: the mounts, paths (including `/api/v1`), status codes, bodies and the OpenAPI document stay as they are until the API batch.

## Requirements

- **E01-REQ-93 — Route file names:** Each file in `src/routes/` shall be named `<resource>_route.ts` (`auth_route.ts`, `review_route.ts`, `user_route.ts`, `movie_route.ts`, `health_route.ts`, `docs_route.ts`), plus `index.ts`.
- **E01-REQ-94 — Route file form:** Each route file shall create its router with `express.Router()` and export it with `export = router`.
- **E01-REQ-95 — No named router exports:** No route file shall export a named router.
- **E01-REQ-96 — Router names in the app:** The `src/app.ts` module shall import the routers as `authRoute`, `reviewRoute`, `userRoute`, `movieRoute`, `healthRoute` and `docsRoute`.
- **E01-REQ-97 — Direct route lines:** Each API route shall be one `router.<verb>(path, ...middleware, controller.method.bind(controller))` line in its route file.
- **E01-REQ-98 — Check order:** WHEN a request reaches a protected route, the route line shall check the token, the input and the role, in that order, before the handler.
- **E01-REQ-99 — Doc registration:** The `registerDoc` function in `src/common/register_doc.ts` shall register one OpenAPI operation in `openApiRegistry`.
- **E01-REQ-100 — Doc-only:** The `registerDoc` function shall take no Express router.
- **E01-REQ-101 — No patch method:** The `HttpMethod` type of `registerDoc` shall list `get`, `post`, `put` and `delete` only.
- **E01-REQ-102 — Registration beside each route:** Each API route line shall have a `registerDoc` call beside it.
- **E01-REQ-103 — Auth agrees with docs:** A documented operation shall carry bearer security exactly when its route line holds `authenticate`.
- **E01-REQ-104 — defineRoute gone:** The files under `src/`, outside the tests, shall contain neither `defineRoute` nor a `src/common/define_route.ts` file.
- **E01-REQ-105 — Admin router gone:** The project shall not contain `src/routes/admin_routes.ts`.
- **E01-REQ-106 — Movie router:** The `movie_route.ts` file shall export an empty router for Half B's movie routes.
- **E01-REQ-107 — Index router:** The `src/routes/index.ts` file shall answer `GET /` with `Movie Reviews API` through `res.send`.
- **E01-REQ-108 — Index not mounted:** The app shall not mount the index router before the API batch.
- **E01-REQ-109 — Same HTTP behavior:** WHEN a client calls any route, the API shall answer as before.
- **E01-REQ-110 — Same OpenAPI document:** The document at `GET /api-docs.json` shall list the same operations as before.
- **E01-REQ-111 — Docs agree with routes:** The README, `lectures.md`, the pair contract and the arch spine shall name the `_route.ts` files, `registerDoc` and the `export = router` form.

## Invariants & Boundaries

- Binding invariants: `INV-2` (a create, update or delete without a valid token is still 401): the `authenticate` middleware moves from `defineRoute` into each route line, and a test pins that every documented protected operation has it. `INV-9` (validate first, before any write): `validate(...)` stays between `authenticate` and the handler. `INV-11` (docs match the routes): the docs-parity test keeps passing; the OpenAPI document does not change. `INV-12` (hermetic tests): tests use the local MongoDB at `MONGO_URI`.
- Must not change: the HTTP API (paths including `/api/v1`, methods, status codes, bodies, error shape, `req.user` shape), and the order token, input, role, handler. No test is skipped, disabled or weakened; tests of `defineRoute` are replaced by tests of `registerDoc` and of the route lines.
- Boundary: `src/routes/index.ts` is created but not mounted (mounting changes `GET /`, which is the API batch). Relative paths such as `/:id`, the `/auth`, `/reviews`, `/users`, `/movies` mounts, `sendError`, `{ status: 'fail' }` bodies, header-based refresh and `request.rest` are the API batch; the test restructure is Batch 4.
- Supersedes: the story 1.1 contract wording `defineRoute` (pair contract 3.4) and the `*_routes.ts` names (E01-REQ-25 layering test list).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-93, E01-REQ-105, E01-REQ-106 | Read `src/routes/` | Exactly `auth_route.ts`, `docs_route.ts`, `health_route.ts`, `index.ts`, `movie_route.ts`, `review_route.ts`, `user_route.ts`; no `admin_routes.ts`; `movie_route.ts` is an empty router | Unit test |
| E01-REQ-94, E01-REQ-95, E01-REQ-96 | Read each route file and `app.ts` | `express.Router()`, `export = router`, no named router export; the six import names in `app.ts` | Unit test |
| E01-REQ-97, E01-REQ-98 | Read the route files; call each route | One `router.<verb>` line per route with `.bind(controller)`; token, then input, then role, then handler | Unit and API tests |
| E01-REQ-99, E01-REQ-100, E01-REQ-101, E01-REQ-104 | Import `register_doc`; read `src/common/` | A call registers the operation, adds the standard 400, 401 and 403 responses, needs an example for a body, and takes no router; `HttpMethod` has no `patch`; no `define_route.ts` or `defineRoute` | Unit test |
| E01-REQ-102, E01-REQ-103 | Walk every route file's router and the registry | Each route has an operation, and an operation has bearer security exactly when its route holds `authenticate`; the doc says `auth: 'admin'` exactly when the line holds `authorize('admin')`; each `validate(...)` schema is the object given to `registerDoc` | Unit test |
| E01-REQ-107, E01-REQ-108 | Read `index.ts`; mount it on a test app; request `/` on the real app | `GET /` answers 200 `Movie Reviews API` on the test app; the real app still answers 404 | Unit and API tests |
| E01-REQ-109, E01-REQ-110 | `npm test` | Every API and docs test of stories 1.1 to 1.9 passes with the same assertions; the docs-parity test passes; the OpenAPI document is unchanged | CLI |
| E01-REQ-111 | Read README, `lectures.md`, pair contract, arch spine | `_route.ts` names, `registerDoc`, `export = router`, no `defineRoute` | Unit test, review |

Verify: `npm ci && npm run lint && npm run typecheck && npm test` passes with a local MongoDB running; `npx tsc` emits `dist/src/server.js`; `npx prettier --check .` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- predecessor — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-models-controllers-and-app-follow-the-lectures.md
- source — _bmad-output/initiative-movie-reviews-api/lectures-checklist.md, section 4, Batch 3
- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Amit asked that the code follows the lecture decks strictly; the audit is `lectures-checklist.md`. This story is its Batch 3 (rows A7, R1, R2, R6, R7, F3, and the route-file part of D3).

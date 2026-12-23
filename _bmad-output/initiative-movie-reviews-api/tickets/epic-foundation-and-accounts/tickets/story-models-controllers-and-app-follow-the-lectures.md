---
id: 9
type: story
title: "Models, controllers, common middleware, app and server follow the lectures"
parent: epic-foundation-and-accounts
covers: [E01-REQ-65, E01-REQ-66, E01-REQ-67, E01-REQ-68, E01-REQ-69, E01-REQ-70, E01-REQ-71, E01-REQ-72, E01-REQ-73, E01-REQ-74, E01-REQ-75, E01-REQ-76, E01-REQ-77, E01-REQ-78, E01-REQ-79, E01-REQ-80, E01-REQ-81, E01-REQ-82, E01-REQ-83, E01-REQ-84, E01-REQ-85, E01-REQ-86, E01-REQ-87, E01-REQ-88, E01-REQ-89, E01-REQ-90, E01-REQ-91, E01-REQ-92]
okrs: [OKR-2, OKR-4]
invariants: [INV-8, INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/lectures-checklist.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [8]
refined: true
hitl: false
risk: high
---

# Models, controllers, common middleware, app and server follow the lectures

## Description

Batch 2 of the lecture-conformance work (`lectures-checklist.md`, section 4). The models, the base controller and the resource controllers, the auth controller, the middleware, the app module and the server move to the names, files and code shapes of the lecture decks. The app module exports a promise that resolves with the Express app after MongoDB connects, and the middleware moves from `src/middleware/` to `src/common/`. No HTTP behavior changes: routes, mounts, status codes, bodies and error shapes stay as they are until the API batch.

## Requirements

- **E01-REQ-65 — Model exports:** Each file in `src/models/` shall export its Mongoose model as the default export: `Review`, `User` or `Movie`.
- **E01-REQ-66 — Model interfaces:** Each model file shall name its interface `IReview`, `IUser` or `IMovie`, and export no schema object.
- **E01-REQ-67 — Model registration:** Each model shall register through `mongoose.model` with no re-registration guard.
- **E01-REQ-68 — User fields:** The `User` model shall store the bcrypt hash in `password` and the refresh tokens in `refresh_tokens`, both `select: false`.
- **E01-REQ-69 — Base controller constructor:** The `BaseController<T>` constructor shall take only the model; its 404 text is the overridable field `notFoundMessage`.
- **E01-REQ-70 — Base controller post:** WHEN a client creates a document, the `post` handler shall build it with `new this.model(req.body)` and `save()`.
- **E01-REQ-71 — Controller factory:** The `base_controller.ts` file shall default-export `createController`, which returns a `BaseController` for a model.
- **E01-REQ-72 — Resource controllers:** The review and user controllers shall extend `BaseController` and default-export `reviewController` and `userController`.
- **E01-REQ-73 — Controller files:** The controller files shall be named `review_controller.ts` and `user_controller.ts`.
- **E01-REQ-74 — Handler signature:** Every controller handler shall have the signature `(req: Request, res: Response)`.
- **E01-REQ-75 — Handler input:** Every controller handler shall read its input from `req.params`, `req.query` and `req.body`.
- **E01-REQ-76 — Auth controller:** The auth controller shall default-export `{ register, login, logout, refresh }`, which are plain `(req, res)` functions.
- **E01-REQ-77 — Auth handler logs:** The auth handlers shall not print debug output (changed 2026-12-23; they used to log their own name, as in the slides).
- **E01-REQ-78 — Middleware in common:** The `authenticate`, `authorize`, `assertOwnerOrAdmin`, `validate`, `errorHandler` and `notFound` middleware shall live in `src/common/`.
- **E01-REQ-79 — Authenticate default export:** The `auth_middleware.ts` file shall default-export `authenticate`.
- **E01-REQ-80 — Folders gone:** The project shall not contain `src/middleware/` or `src/db/`.
- **E01-REQ-81 — Validate writes back:** WHEN `validate` accepts a request, it shall replace `req.body`, `req.params` and `req.query` with the parsed values.
- **E01-REQ-82 — No validated property:** The request shall not carry a `validated` property.
- **E01-REQ-83 — App promise:** The `src/app.ts` module shall export, with `export =`, a promise that resolves with the Express app.
- **E01-REQ-84 — App connects:** WHEN the app promise starts, it shall connect MongoDB with `mongoose.connect(process.env.MONGO_URI)` and log the connection events.
- **E01-REQ-85 — App builds:** WHEN MongoDB is connected, the app promise shall build the Express app with `body-parser`, register Half A's ports and resolve with it.
- **E01-REQ-86 — Old app names gone:** The `src/app.ts` module shall not export `initApp`, `createApp` or `API_PREFIX`.
- **E01-REQ-87 — Server:** WHEN the app promise resolves, `src/server.ts` shall listen on `process.env.PORT || 3000`.
- **E01-REQ-88 — Health reads the connection:** WHEN a client requests `GET /health`, the health controller shall read `mongoose.connection.readyState` itself.
- **E01-REQ-89 — Service creates users:** The user service shall create users with `new User({...}).save()`.
- **E01-REQ-90 — No hash at load:** The services shall not hash a password at module load.
- **E01-REQ-91 — Same HTTP behavior:** WHEN a client calls any route, the API shall answer as before, except that it parses a urlencoded body (row A5).
- **E01-REQ-92 — Docs agree with structure:** The README, `lectures.md` and the pair contract shall name the new files, exports and the app promise.

## Invariants & Boundaries

- Binding invariants: `INV-8` (no password hash or refresh token in a response): the renamed `password` and `refresh_tokens` fields stay `select: false` and out of every DTO. `INV-11` (docs match the routes): the Swagger document and the docs-parity test keep passing. `INV-12` (hermetic tests): tests use the local MongoDB at `MONGO_URI`.
- Must not change: the HTTP API (paths including `/api/v1`, methods, status codes, bodies, error shape, `req.user` shape); no test is skipped, disabled or weakened. Tests of removed code (`initApp`, `createApp`, `connectDb`, `req.validated`) are replaced by tests of the new code.
- Boundary: route files and `defineRoute` are Batch 3; every HTTP change (the `{ status: 'fail' }` error body, JWT claim `_id`, header-based refresh, `sendError`, plain-array lists, `GET /`, `req.user._id`) is the API batch; the test restructure is Batch 4.
- Supersedes: E01-REQ-25 (the `src/middleware/` folder), E01-REQ-27 (`initApp()`), and the story 1.1 to 1.5 contract wording `createApp()`, `initApp()` and `req.validated` (pair contract 3.4).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-65, E01-REQ-66, E01-REQ-67, E01-REQ-68 | Import the three model files | Default export is the model; the interface and the User fields have the lecture names; `password` and `refresh_tokens` are not selected by default | Integration and unit tests |
| E01-REQ-69, E01-REQ-70, E01-REQ-71 | `createController(Model)`; `post` with a body | 201 with the saved document; `notFoundMessage` can be overridden | Integration test |
| E01-REQ-72, E01-REQ-73, E01-REQ-74, E01-REQ-75 | Import the controllers | Default-exported instances; handlers take `(req, res)` and read `req.*` | Unit and integration tests |
| E01-REQ-76, E01-REQ-77 | Call `register`, `login`, `logout`, `refresh` | Same results as before; no debug output | Unit test |
| E01-REQ-78, E01-REQ-79, E01-REQ-80, E01-REQ-81, E01-REQ-82 | Read `src/`; send a request through `validate` | Files in `src/common/`; no `src/middleware/` or `src/db/`; parsed values on `req.body`, `req.params`, `req.query`; no `validated` | Unit test |
| E01-REQ-83, E01-REQ-84, E01-REQ-85, E01-REQ-86, E01-REQ-87 | Await the app promise; read `server.ts` | The app answers requests; `connection.readyState` is 1; the server file is the slide code | API and unit tests |
| E01-REQ-88 | `GET /health` | 200 while connected | API test |
| E01-REQ-89, E01-REQ-90 | Register a user; read `src/services/` | Stored `password` is a bcrypt hash; no `hashSync` | Integration and unit tests |
| E01-REQ-91 | `npm test` | Every API test of stories 1.1 to 1.8 passes with the same assertions | CLI |
| E01-REQ-92 | Read README, `lectures.md`, pair contract | New file names, `appPromise`, no `initApp()` | Unit test, review |

Verify: `npm ci && npm run lint && npm run typecheck && npm test` passes with a local MongoDB running; `npx tsc` emits `dist/src/server.js`; `npx prettier --check .` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- predecessor — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-lectures-tooling-config-and-env.md
- source — _bmad-output/initiative-movie-reviews-api/lectures-checklist.md, section 4, Batch 2
- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Amit asked that the code follows the lecture decks strictly; the audit is `lectures-checklist.md`. This story is its Batch 2 (rows F4, F6, F10, A1-A3, A5, A8, A11, C1-C3, C6, C7, C9, C10, C13, C15, M1-M4, M7-M9, D4).
- Decision: 2026-12-17 — The app promise logs a failed connect and then rejects (the slide only logs), so the server stops with an error; the `hashSync` decoy is replaced by a precomputed bcrypt hash constant (improvement round 1; first draft: a lazy async hash), because the existing "no timing shortcut" test must stay green; both are recorded in `lectures.md`.

---
id: 5
type: story
title: "The code follows the course lectures' layout and test tooling"
parent: epic-foundation-and-accounts
covers: [E01-REQ-25, E01-REQ-26, E01-REQ-27, E01-REQ-28, E01-REQ-29, E01-REQ-30, E01-REQ-31, E01-REQ-32]
okrs: [OKR-2, OKR-4]
invariants: [INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/lectures.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
after: [4]
refined: true
hitl: false
risk: high
---

# The code follows the course lectures' layout and test tooling

## Description

The source moves to the lecture layout (routes, controllers with a BaseController, models, middleware), the app starts through `initApp()`, tests run on Jest with ts-jest and supertest, and the lecture scripts and `.testenv` work. Behavior of every route stays the same.

## Requirements

- **E01-REQ-25 — Lecture layout:** The source tree shall use the lecture layout: `src/app.ts`, `src/server.ts`, `src/routes/`, `src/controllers/`, `src/models/` and `src/middleware/`.
- **E01-REQ-26 — Base controller:** The controllers shall share a generic `BaseController` class that holds a Mongoose model.
- **E01-REQ-27 — App promise:** The app module shall export an `initApp()` function that connects MongoDB and then resolves with the Express app.
- **E01-REQ-28 — Jest runner:** The test suite shall run with Jest, `ts-jest` and `supertest`.
- **E01-REQ-29 — Jest settings:** The Jest configuration shall match only `.test.ts` files, run in band and report coverage to `coverage/lcov-report`.
- **E01-REQ-30 — Test env file:** WHEN `NODE_ENV` is `test`, the config module shall load `.testenv` instead of `.env`.
- **E01-REQ-31 — Lecture scripts:** The package scripts shall include `test`, `start`, `lint` and `devstart` as the lectures define them.
- **E01-REQ-32 — Dev server:** WHEN a developer runs `npm run devstart`, nodemon shall run `src/server.ts` through ts-node.
- **Build:** The TypeScript build shall emit CommonJS to `dist/` as the lecture `tsconfig.json` does, with `strict` on.
- **Tests location:** The tests shall live under `src/tests/` and end in `.test.ts`.
- **No Vitest:** The project shall not depend on Vitest after this story.
- **Contract update:** The pair contract shall name the new file paths and the Jest tooling for both halves.
- **README update:** The README shall show the lecture layout, the Jest commands and `npm run devstart`.
- **Layering test:** The layering test shall check that routes import only controllers, middleware, `common/`, `schemas/` and `contracts/` (the Swagger router also reads `src/docs`), and never a service, a model or the config.

## Invariants & Boundaries

- Binding invariants: `INV-11`, `INV-12`
- Must not change: the behavior of earlier stories, except where this story's requirements change it; their tests stay green after they are updated to the new shape.
- Boundary: Half B's routers stay empty; this story updates the pair contract so Half B follows the same lecture methods.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-25 | List `src/` | `app.ts`, `server.ts`, `routes/`, `controllers/`, `models/`, `middleware/` exist; `src/modules/` is gone | Unit test |
| E01-REQ-26 | Read `src/controllers/base_controller.ts` | A generic class with the model as a member; review and user controllers extend or use it | Unit test |
| E01-REQ-27 | `await initApp()` in a test | Resolves with an Express app after MongoDB connects | API test |
| E01-REQ-28, 29 | `npm test` | Jest runs every `src/tests/**/*.test.ts` in band and passes; `npm run test:coverage` writes `coverage/lcov-report/index.html` | CLI |
| E01-REQ-30 | `NODE_ENV=test` | Config reads `.testenv` | Unit test |
| E01-REQ-31, 32 | `npm run devstart` | nodemon starts the server through ts-node | Manual run |
| Behavior | Every earlier API test, ported to Jest | Same status codes and bodies as before | API tests |

Verify: `npm ci && npm test` passes on Jest with the same API behavior; `npm run devstart` serves `/api-docs`; `src/` follows the lecture layout.

## References

- source — _bmad-output/initiative-movie-reviews-api/lectures.md
- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Amit asked to follow the lectures strictly; see `lectures.md`.
- Move files with `git mv` so history follows them.
- The repository layer folds into controllers and models as the lectures do; shared logic such as rating totals and the review cascade stays in `src/services/` under the controllers.
- Keep `src/contracts/` (pair contract types and ports) and `src/docs/` (Swagger).

---
title: "Course lectures — methods this project follows"
status: final
created: 2026-12-17
sources:
  - "Lecture 01 A — introduction, node setup (Google Slides, shared by Amit)"
  - "Lecture 01 B — MongoDB"
  - "Lecture 01 C — Migration to TypeScript"
  - "Lecture 02 A — Authorization"
  - "Lecture 02 B — Unit testing"
---

# Course lectures — methods this project follows

Amit asked that the project follow the definitions, methods and concepts taught in the course lectures strictly. This file records what the five lectures teach that bears on the code, and what the project does about each point. The lectures win over earlier planning documents where they disagree.

| Topic | What the lectures teach | Project decision |
|---|---|---|
| REST | CRUD over HTTP: Create = POST, Read = GET, Update = PUT, Delete = DELETE; JSON bodies; URL params, path params and POST body | Update routes use PUT (story 3.3; Half B: movies and roles) |
| Server architecture | `app` is the entry point and builds the server; `routes` handle URL routing with `express.Router` per resource; `controllers` handle requests and responses; `models` hold Mongoose schemas | Lecture layout `src/routes/`, `src/controllers/`, `src/models/` (story 1.5) |
| Generic controller | A `BaseController` class with the Mongoose model as a member gives CRUD to every resource; custom controllers inherit and override; bind methods when passing them to routes | `BaseController` in `src/controllers/` (story 1.5) |
| App and server split | `server` listens; `app` exports a Promise (`initApp`) that resolves after MongoDB connects, so tests and server wait for the DB | `initApp()` (story 1.5) |
| Mongoose | Schema, model, validation, query builder, hooks; `deleteOne`, `deleteMany`, `findOneAndUpdate`; async/await | Already used |
| TypeScript | `tsconfig.json` with `module: commonjs`, `strict`, `outDir: dist`; ESLint; nodemon with ts-node; `@types` packages | CommonJS build, nodemon + ts-node `devstart` (story 1.5) |
| Environment | `.env` for settings and secrets; secrets generated with `openssl rand -hex 64`; tests load `.testenv` when `NODE_ENV` is `test` | `.testenv` (story 1.5) |
| Testing | Jest with `ts-jest` and `supertest`; `*.test.ts` only; `--runInBand`; `--coverage` with the report in `coverage/lcov-report`; `testTimeout`; clean the DB before and after tests; TDD | Jest replaces Vitest (story 1.5); tests use an in-memory MongoDB that is cleaned before and after each test |
| JWT | Header, payload and signature; signed with a server secret; the server verifies by recomputing the signature; access token sent in the Authorization header (`JWT <token>` in the lecture tests) | `authenticate` accepts `JWT` and `Bearer` (story 1.6) |
| Register | Validate input, check the user is not registered, hash the password with `bcrypt`, save, return the user | Register returns the user; `bcrypt` replaces `bcryptjs` (story 1.6) |
| Login | Validate input, find the user, compare the password, generate and return tokens | Login returns `accessToken` and `refreshToken` (story 1.6) |
| Refresh tokens | Short-lived access tokens; refresh token gets a new pair; refresh tokens are single use (rotation) and stored on the user as an array (multiple devices); reuse of an old refresh token invalidates all of the user's refresh tokens; logout invalidates the given refresh token | `POST /auth/refresh`, `POST /auth/logout` (story 1.6) |
| Git | GitHub flow: branch, commits, pull request (merge main into the branch on conflict), merge, delete the branch | Merged branches are deleted |

Kept on purpose, because the lectures show them only as examples, not rules: create routes answer 201 (the lecture test shows 200 for a create); services hold shared logic such as rating totals, under the controllers; tests use `mongodb-memory-server` so they need no local MongoDB.

---
title: "Movie Reviews REST API — Initiative PRD"
template: prd
label: "Initiative PRD"
version: 1.5.0
status: final
created: 2026-12-17
updated: 2026-12-17
stakes: internal (graded university assignment)
sources:
  - "uploads: מטלה 1.docx (assignment brief, Hebrew)"
  - ../brief-movie-reviews-api/brief-movie-reviews-api.md
  - ../brainstorm-movie-reviews-api/brainstorm-movie-reviews-api.md
---

# Movie Reviews REST API — Initiative PRD

## Table of Contents

- [Problem and users](#problem-and-users) — who, why, non-users
- [OKRs](#okrs) — how the delivery is graded
- [Scope and non-goals](#scope-and-non-goals) — in, later, never
- [Invariants](#invariants) — rules every epic inherits
- [Shared nouns and seams](#shared-nouns-and-seams) — User, Movie, Review, ER diagram
- [Journeys](#journeys) — UJ-1 to UJ-5
- [Capabilities Matrix](#capabilities-matrix) — CAP to epic to OKR
- [Epic map](#epic-map) — E01 to E04, first epic
- [Deferred decisions and risks](#deferred-decisions-and-risks) — OQ-N, risks

## Problem and users

Readers: the student pair building this, the architect and UX passes that follow, and the coding agents that implement the stories. Inputs: the assignment brief, the [product brief](../brief-movie-reviews-api/brief-movie-reviews-api.md) and the [brainstorm intent](../brainstorm-movie-reviews-api/brainstorm-movie-reviews-api.md).

The assignment asks for a REST API for a movie catalog with reviews, ratings and users with permissions, on Node.js, Express, TypeScript, MongoDB (Mongoose), JWT and Swagger, with unit, integration and API tests written test-first. The brief leaves rules open on purpose, such as which actions need a login and whether a movie stores its creator. A grader with limited time judges the result by running it and reading it.

Who it serves:

- **Grader** — verifies each requirement quickly and checks engineering quality.
- **Movie fan** — browses and searches without an account; registers to add movies and write reviews.
- **Admin** — moderates movies and reviews and manages user roles.

The work is split 50/50 between two students along module lines; see the [pair contract](../pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md).

Non-users: anyone expecting a web or mobile app. This product is the API and its Swagger UI only.

## OKRs

**Objective 1 — A grader can verify every requirement in under 15 minutes.**

| ID | Measure | Today | Passable | Good | Excellent | How measured, when | Epics |
|---|---|---|---|---|---|---|---|
| **OKR-1 — Requirement traceability** | Share of assignment requirements mapped in the README to an endpoint and a passing test | 0% | 100% mapped to an endpoint | 100% mapped to endpoint and test | 100%, each with a Swagger example too | README table review, at each epic close | E01–E04 |
| **OKR-2 — Clone to green** | Commands from fresh clone to passing tests, with no external services | n/a | ≤ 3 commands | `npm ci && npm test` | Same, plus CI green on every PR | CI run on main; manual fresh-clone check at E04 close | E01, E04 |
| **OKR-3 — Docs coverage** | Share of routes documented in Swagger with request and response examples | 0% | 100% routes listed | 100% with schemas and examples | Plus an automated test that fails when a route is undocumented | Docs-parity API test, every CI run | E01–E04 |

**Objective 2 — The API behaves correctly and safely at every edge.**

| ID | Measure | Today | Passable | Good | Excellent | How measured, when | Epics |
|---|---|---|---|---|---|---|---|
| **OKR-4 — Test coverage** | Line coverage of `src/` | 0% | 70% | 80% | 90% | `npm run test:coverage` in CI | E01–E04 |
| **OKR-5 — Edge-path tests** | Share of protected endpoints with API tests for 401, 403 (where ownership applies) and 400 | 0% | 100% for 401 | 100% for 401, 403 and 400 | Plus 404 and 409 paths everywhere they apply | API test inventory, at each epic close | E01–E04 |
| **OKR-6 — Rating correctness** | Rating-summary mismatches after randomized review create, update and delete sequences | n/a | 0 in scripted tests | 0 in scripted plus property-style tests | 0, plus a consistency check script | Integration tests, every CI run | E03, E04 |

Counter-metrics:

- Coverage (OKR-4) is kept honest by OKR-5: line coverage without edge-path tests does not count as Good.
- Docs coverage (OKR-3) is kept honest by the docs-parity test: hand-written docs that drift fail the build.

## Scope and non-goals

**In now:**

- Movies: create, read, update, delete; list with text search, filters, sort and pagination.
- Reviews: create, read, update, delete; 1 to 5 integer rating with text; one per user per movie.
- Rating summary (review count, average) on movie details and list items.
- Users: register, login (JWT), own profile; roles `user` and `admin`; admin user management.
- Validation, central error handling, Swagger UI, health endpoint, seed script, README, CI, lint.

**Later (and what would bring it in):**

- Web client — if a follow-up assignment asks for a frontend.
- Review "helpful" votes and a rating histogram — if the core ships early with time to spare.
- Refresh tokens and logout — if sessions longer than the token lifetime are needed.

**Never (for this initiative):**

- Recommendations, watchlists, social features.
- Importing data from external movie databases.
- Separate entities for directors or actors.
- Soft delete or audit history.

Scope weight: four epics for a student pair is realistic because E01 sets up the patterns the other three reuse. If time runs short, E04's polish items (histogram-free admin, CI, README) are the parts to trim, never the tests.

## Invariants

- **INV-1 — Public reads:** The API shall serve every `GET` request for movies, reviews and the rating summary without authentication.
- **INV-2 — Authenticated writes:** IF a create, update or delete request has no valid access token, THEN the API shall reject the request with status 401.
- **INV-3 — Owner or admin:** IF a user who is neither owner nor admin changes a movie or review, THEN the API shall reject the request with status 403.
- **INV-4 — One review per movie:** IF a user submits a second review for the same movie, THEN the API shall reject the request with status 409.
- **INV-5 — Rating consistency:** The API shall keep each movie's review count and average rating equal to the values computed from that movie's reviews after every review change.
- **INV-6 — Error shape:** The API shall return every error response in the standard error shape.
- **INV-7 — Password secrecy:** The API shall store passwords only as salted hashes.
- **INV-8 — No hash exposure:** The API shall exclude password hashes from every response.
- **INV-9 — Validate first:** IF a request body, query or path parameter fails validation, THEN the API shall reject the request with status 400 before any database write.
- **INV-10 — Self-registered role:** The API shall assign the role `user` to every self-registered account.
- **INV-11 — Docs parity:** The API shall document every route in the OpenAPI document served at `/api-docs`.
- **INV-12 — Hermetic tests:** The test suite shall run without network access to external services.

## Shared nouns and seams

| Noun | What it is | Major states | Record held by |
|---|---|---|---|
| **User** | A registered account with email, display name, password hash and role | active, deleted | MongoDB `users` |
| **Role** | `user` or `admin`; decides admin-only actions | user, admin | Field on User |
| **AccessToken** | Signed JWT carrying the user id and role, with an expiry | valid, expired, invalid | Client only (stateless) |
| **Movie** | A catalog entry: title, release year, genres, director, actors, description, creator | active, deleted | MongoDB `movies` |
| **Genre** | A value from a fixed list; a movie has one or more | n/a | Enum in code |
| **Review** | One user's 1 to 5 rating and text for one movie | active, edited, deleted | MongoDB `reviews` |
| **RatingSummary** | Review count and average rating of a movie | updated on every review change | Fields on Movie |
| **ErrorResponse** | Standard error body `{ error: { code, message, details? } }` | n/a | API contract |
| **Page** | List envelope: items, page, limit, total, totalPages | n/a | API contract |

```mermaid
erDiagram
  USER ||--o{ MOVIE : "creates"
  USER ||--o{ REVIEW : "writes"
  MOVIE ||--o{ REVIEW : "receives"
  MOVIE ||--|| RATING_SUMMARY : "embeds"
```

Seams:

| System | What crosses | Other side owned by |
|---|---|---|
| MongoDB | Documents for users, movies, reviews | Local or hosted MongoDB; in-memory server in tests |
| Swagger UI | OpenAPI document; try-it-out requests with bearer token | Generated by this API |
| GitHub Actions | Lint, type check and test runs on each PR | Repository owner |
| Grader | Clone, install, test, seed, explore docs | Course staff |

```mermaid
flowchart LR
  G[Grader or client] -->|HTTP + JWT| API[Movie Reviews API]
  G -->|browser| SW[Swagger UI /api-docs]
  SW -->|try it out| API
  API -->|Mongoose| DB[(MongoDB)]
  CI[GitHub Actions] -->|npm test| API
```

## Journeys

- **UJ-1 — Grader verifies the submission.** Noa, a teaching assistant, clones the repo, runs install and tests (E01), seeds data and starts the server (E04), opens Swagger, logs in as the seeded admin and authorizes (E01), then tries catalog, review and admin calls (E02, E03, E04). She ends with every requirement checked off against the README map (E04).
- **UJ-2 — Fan finds a good movie.** Dana, without an account, lists dramas sorted by rating (E02), opens one movie and sees its review count and average (E03), then reads its newest reviews (E03).
- **UJ-3 — Fan reviews a movie.** Dana registers and logs in (E01), posts a 4-star review (E03), sees the movie's average change (E03), edits the review to 5 stars, and sees the average change again (E03). A second review attempt on the same movie is refused (E03).
- **UJ-4 — Fan adds a missing movie.** Dana logs in (E01), adds a movie and later fixes its description (E02). Another user tries to edit it and is refused (E01, E02).
- **UJ-5 — Admin moderates.** Avi, the admin, deletes an abusive review and the movie rating updates (E03). He promotes a trusted user to admin, then deletes a spam account, whose reviews are removed and ratings updated (E04).

```mermaid
flowchart LR
  A[Browse and search<br/>E02] --> B[Movie details + rating<br/>E03]
  B --> C{Has account?}
  C -- no --> D[Register / log in<br/>E01]
  C -- yes --> E[Write or edit review<br/>E03]
  D --> E
  E --> B
  F[Admin moderation<br/>E03, E04] --> B
```

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
|---|---|---|---|
| **CAP-1 — Identity and access** | Register, login, JWT auth, roles, ownership checks | E01 | OKR-5 |
| **CAP-2 — Catalog management** | Create, read, update, delete movies | E02 | OKR-1, OKR-5 |
| **CAP-3 — Discovery** | Search, filter, sort and paginate movies | E02 | OKR-1 |
| **CAP-4 — Reviews** | Create, read, update, delete reviews | E03 | OKR-1, OKR-5 |
| **CAP-5 — Rating summary** | Maintain and show review count and average rating | E03, E04 | OKR-1, OKR-6 |
| **CAP-6 — User administration** | List users, change roles, delete users with cascade | E04 | OKR-1, OKR-5 |
| **CAP-7 — Verifiable delivery** | Error handling, validation, Swagger, tests, CI, seed, README | E01, E04 | OKR-2, OKR-3, OKR-4 |

## Epic map

### E01: Foundation and accounts

- Owns CAP-1, CAP-7 (foundation part).
- Delivers the running service skeleton (config, health, error shape, validation, Swagger, test harness, lint) plus register, login, own profile, roles and the auth middleware every later epic reuses.
- Done when: a new user registers, logs in, calls `GET /users/me` with the token, and all three test layers run green in one command.
- Moves OKR-2, OKR-3, OKR-4, OKR-5. Needs nothing.
- Saved for this epic: JWT expiry default 1 day, configurable by env; admin account created by the seed script from env variables, never by registration.

### E02: Movie catalog and discovery

- Owns CAP-2, CAP-3.
- Delivers movie create, read, update, delete with creator stored, and the list endpoint with search, filters, sort and pagination.
- Done when: a logged-in user adds a movie, anyone finds it by title search and genre filter, and a non-owner gets 403 on edit.
- Moves OKR-1, OKR-3, OKR-5. Needs auth middleware and error shape from E01.
- Saved for this epic: genres are a fixed list and a movie has one or more; reject a duplicate title and release year (case-insensitive) with 409; page size default 20, max 100.

### E03: Reviews and ratings

- Owns CAP-4, CAP-5.
- Delivers review create, read, update, delete under a movie, and the stored rating summary shown on movie details and lists, plus sort by rating.
- Done when: two users review a movie, the details show count 2 and the right average, and an edit or delete updates both.
- Moves OKR-1, OKR-5, OKR-6. Needs Movie from E02 and auth from E01.
- Saved for this epic: deleting a movie deletes its reviews; average shown rounded to one decimal; reviews listed newest first by default; `GET /users/me/reviews` lists my own reviews.

### E04: Administration and submission readiness

- Owns CAP-6, CAP-5 (cascade on user delete), CAP-7 (delivery part).
- Delivers admin user list, role change and user delete with review cascade and rating recalculation, the seed script, README with requirement map and design decisions, and CI.
- Done when: the admin deletes a user and every affected movie rating is correct, and a fresh clone reaches green tests and a working Swagger demo by following the README.
- Moves OKR-1, OKR-2, OKR-4, OKR-6. Needs E01 to E03.
- Saved for this epic: an admin cannot delete or demote their own account; the README includes a demo script for the required video.

**First epic:** E01, because every other epic reuses its error shape, validation, auth middleware and test harness. Least certain: E03, since rating consistency under concurrent edits is the hardest rule to get right.

## Deferred decisions and risks

| ID | Decision or question | Settled by | Needed by |
|---|---|---|---|
| **OQ-1 — Frontend** | Is a web UI wanted beyond Swagger UI? The brief names none. | Amit | Before epics are sliced |
| **OQ-2 — Repository** | Which GitHub repository hosts the code and PRs | Amit | Before the first PR |
| **OQ-3 — Text search method** | MongoDB text index or case-insensitive regex on title | Architecture (E02) | E02 inception |
| **OQ-4 — Concurrency on ratings** | Atomic increments versus recompute on each change | Architecture (E03) | E03 inception |
| **OQ-5 — Genre list** | Exact list of allowed genres | E02 | E02 inception |

Risks:

- **Rating drift** under concurrent edits or cascades breaks INV-5. Mitigation: one service owns all rating updates; integration tests cover cascades (OKR-6).
- **Scope creep** from "nice" features eats test time. Mitigation: non-goals above; tests are never trimmed.
- **In-memory MongoDB download** can fail on restricted networks or CI. Mitigation: cache the binary in CI and document `MONGOMS_*` settings.

## Assumptions

- Rating scale is integer 1 to 5 (brief says only "numeric"). Affects INV-5, E03.
- Any registered user may add a movie; only creator or admin may change it. Affects INV-3, E02.
- Deleting a movie or user deletes the related reviews. Affects INV-5, E03, E04.
- The deliverable is the API only (see OQ-1).

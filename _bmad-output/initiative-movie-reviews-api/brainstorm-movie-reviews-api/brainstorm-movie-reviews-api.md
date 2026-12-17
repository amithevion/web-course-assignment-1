---
type: brainstorm-intent
source: ideas.md (117 entries, autonomous session, 2026-12-17)
status: complete
---

# Intent: Movie Reviews REST API

## Why
University assignment 1 (pairs). Build a REST API for a movie catalog with reviews and ratings. The brief deliberately leaves gaps (which actions need auth, whether the creator is stored, etc.). Grading rewards sound, explicit, tested decisions on those gaps.

## Fixed by the brief
Node.js + Express + TypeScript; MongoDB via Mongoose; separation of concerns; REST documented with Swagger; JWT user management with permissions; Unit, Integration and API tests using TDD; Git + public GitHub repo with frequent commits; error handling; data validation.

## Chosen scope (MoSCoW)
- **Must**
  - Movies: create, read, update, delete; search (text on title/description), filter (genre, year range, director, actor, min rating), sort (title, year, rating, newest), paginate. Fields: title, releaseYear, genres[], director, actors[], description, createdBy.
  - Reviews: create, read, update, delete. Rating is an integer 1 to 5 plus free text. One review per user per movie (409 on duplicate).
  - Movie details and list items show `reviewCount` and `averageRating`, kept in sync on the movie (ratingSum + reviewCount) by the review service.
  - Users: register, login (JWT), `GET /users/me`; roles `user` and `admin`; admin seeded from env; admin can list users, change roles, delete users.
  - Permissions: all GETs public; any authenticated user can add a movie (createdBy stored); only creator or admin edits/deletes a movie; authenticated users write reviews; only author or admin edits/deletes a review.
  - Layers: routes, controllers, services, repositories, Mongoose models; zod validation; central error handler with one JSON error shape.
  - Swagger UI at `/api-docs` generated from the same zod schemas, with bearer auth and examples.
  - Tests: unit (services, mocked repos), integration (repositories against in-memory Mongo), API (supertest). `npm test` works with no external DB.
- **Should**: `/api/v1` prefix, `/health`, seed script, README with requirement-to-endpoint-to-test map and design decisions, GitHub Actions CI, ESLint + Prettier, `.env.example`.
- **Could**: rating histogram on details, `GET /users/me/reviews`, docker-compose for local Mongo.
- **Won't (this time)**: frontend app, refresh tokens, soft delete, Person collection for actors, external movie import, recommendations.

## Key insights
1. Every open gap gets a tested decision recorded in README "Design decisions".
2. Storing ratingSum + reviewCount on Movie makes count/average trivial, fast, sortable and easy to test.
3. For an API-only product, the UX is developer experience: Swagger UI, consistent shapes and errors.
4. Public reads + authenticated writes + owner-or-admin mutation is small, defensible and test-rich (401/403/404/409).

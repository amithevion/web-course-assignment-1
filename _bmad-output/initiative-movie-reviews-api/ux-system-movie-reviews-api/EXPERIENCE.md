---
name: Movie Reviews API
status: final
updated: 2026-12-17
sources:
  - ../prd-movie-reviews-api/prd-movie-reviews-api.md
  - ../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
---

# Movie Reviews API — Experience Spine

## Foundation

The product is a REST API. Its users are developers and graders, and its two surfaces are (1) HTTP responses and (2) Swagger UI at `/api-docs`. "Experience" here means: predictable resource shapes, the same error shape everywhere, clear messages, and a docs page where every call can be tried in under a minute. Visual rules live in [DESIGN.md](DESIGN.md). The [architecture spine](../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md) fixes formats (AD-3, AD-8); this file fixes how they read.

## Information Architecture

Swagger groups operations by tag, in this order. The order follows the journeys: get a token first, then browse, then review, then administer.

| Order | Tag | Operations | Reached by |
|---|---|---|---|
| 1 | System | `GET /health` | Smoke check in the demo |
| 2 | Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | First stop: get a token |
| 3 | Movies | `GET /movies`, `POST /movies`, `GET /movies/{id}`, `PUT /movies/{id}`, `DELETE /movies/{id}` | Catalog and discovery |
| 4 | Reviews | `GET /movies/{movieId}/reviews`, `POST /movies/{movieId}/reviews`, `GET /reviews/{id}`, `PUT /reviews/{id}`, `DELETE /reviews/{id}` | Reviews and ratings |
| 5 | Users | `GET /users/me`, `GET /users/me/reviews`, `GET /users`, `PUT /users/{id}/role`, `DELETE /users/{id}` | Profile and admin |

> **Update (story 1.11, pair contract 5.0):** the HTTP API now follows the lecture slides, and where this file disagrees, `pair-contract-movie-reviews-api.md` (sections 3.1 to 3.7) and `README.md` win. There is no `/api/v1` prefix. Reviews are created with `POST /reviews` (body `{ movie, rating, text }`) and listed with `GET /reviews?movie=` and `GET /reviews?user=`; `GET /users/me/reviews` and `/movies/{movieId}/reviews` are gone. Responses are the stored documents (`_id`, `__v`), lists are plain arrays with no paging, errors are `{ "status": "fail", "message": "..." }` (400 for invalid input and for a duplicate, 401 `Unauthorized` and 403 from `authenticate`, 404; no 409, no error codes, no `details`), register answers 200, refresh and logout take the refresh token in the `Authorization: JWT` header. The DTO, `Page`, `AuthResult` and `ErrorResponse` rows below describe the earlier API.
>
> **Update (2026-12-23, pair contract 5.6):** movies and reviews are updated with `PATCH`, lists are `{ data, meta }` pages, register answers 201, duplicates are a 409, wrong credentials and every token failure are a 401, and the refresh path is `POST /auth/refresh-token`. Only the author edits a review.
>
> **Update (2026-12-23, pair contract 5.7):** refresh and logout take the refresh token in the body, `{ refreshToken }`, and the Authorize dialog has only `bearerAuth`.

Resource hierarchy: reviews are created and listed under their movie (`/movies/{movieId}/reviews`) and changed by their own id (`/reviews/{id}`). The API is versioned under `/api/v1`. Docs live outside the version prefix.

Each operation shows a lock icon when it needs a token. The summary line states who may call it, for example "Update a movie (creator or admin)".

→ Composition reference: [mockups/swagger-docs.html](mockups/swagger-docs.html). This spine wins on conflict.

## Voice and Tone

Error and description text is short, plain and specific. It names the field or the rule, never the internals.

| Do | Don't |
|---|---|
| "Rating must be a whole number from 1 to 5." | "Invalid input." |
| "You have already reviewed this movie." | "E11000 duplicate key error collection: reviews" |
| "Only the movie's creator or an admin can change it." | "Forbidden." |
| "Movie not found." | "Cast to ObjectId failed for value ..." |
| "Email or password is incorrect." | "User does not exist." (leaks which part failed) |
| "Log in to do this." | "jwt malformed" |

Operation summaries start with a verb: "List movies", "Add a movie", "Delete a review".

## Component Patterns

The "components" of this product are the resource representations. Each is returned the same way by every endpoint that returns it.

| Representation | Fields (in this order) | Rules |
|---|---|---|
| UserDto | `id`, `name`, `email`, `role`, `createdAt` | Never contains a password hash (INV-8). Email shown only to the user and admins. |
| PublicUser | `id`, `name` | Used inside movies and reviews to show who created or wrote them. |
| MovieDto | `id`, `title`, `releaseYear`, `genres`, `director`, `actors`, `description`, `rating`, `createdBy`, `createdAt`, `updatedAt` | `rating` is the RatingSummary: `{ "average": 4.3, "count": 12 }`; `average` is `null` when `count` is 0. Same shape on list items and details. |
| ReviewDto | `id`, `movieId`, `user`, `rating`, `text`, `createdAt`, `updatedAt` | `user` is a PublicUser. |
| AuthResult | `user`, `accessToken`, `refreshToken`, `expiresIn` | Returned by login. Register returns the UserDto alone; refresh returns a TokenPair (`accessToken`, `refreshToken`, `expiresIn`). |
| Page | `data`, `meta: { page, limit, total, totalPages }` | Every list endpoint. |
| ErrorResponse | `error: { code, message, details? }` | Every error (INV-6). `details` appears only for validation errors: `[{ "path": "rating", "message": "..." }]`. |

Every schema in Swagger has an example filled with realistic sample data from the seed script.

## State Patterns

| State | Status | `error.code` | Message pattern |
|---|---|---|---|
| Created | 201 | — | Body is the new resource |
| Deleted | 204 | — | Empty body |
| Empty list | 200 | — | `data: []`, `total: 0`; never 404 for an empty list |
| Page past the end | 200 | — | `data: []` with real `total` and `totalPages` |
| Invalid input | 400 | `VALIDATION_ERROR` | "Request is invalid." plus one `details` entry per field |
| Malformed id | 400 | `VALIDATION_ERROR` | "id must be a valid id." |
| No or bad token | 401 | `UNAUTHORIZED` | "Log in to do this." or "Your session has expired. Log in again." |
| Wrong credentials | 401 | `UNAUTHORIZED` | "Email or password is incorrect." |
| Not owner / not admin | 403 | `FORBIDDEN` | "Only the {resource}'s {owner} or an admin can {action} it." |
| Missing resource | 404 | `NOT_FOUND` | "{Resource} not found." |
| Unknown route | 404 | `NOT_FOUND` | "Route not found: {METHOD} {path}." |
| Duplicate | 409 | `CONFLICT` | "You have already reviewed this movie." / "A movie with this title and year already exists." / "This email is already registered." |
| Unexpected | 500 | `INTERNAL_ERROR` | "Something went wrong. Try again." No stack trace. |

Order of checks for one request: route exists → token valid (if needed) → input valid → resource exists → permission → conflict.

## Interaction Primitives

- **Authorize per page load:** register, log in, copy `accessToken`, click Authorize, paste (the API reads `Bearer <token>`). The access token lasts 15 minutes; `POST /auth/refresh` swaps the `refreshToken` for a new pair. Swagger UI holds the token only for the open page (`persistAuthorization: false`, story 1.7), as a real client app would; after a reload, click Authorize again.
- **Try it out everywhere:** every operation has a filled example so "Execute" works without typing.
- **Query parameters on `GET /movies`:** `q`, `genre`, `yearFrom`, `yearTo`, `director`, `actor`, `minRating`, `sort` (`title`, `releaseYear`, `rating`, `createdAt`; prefix `-` for descending; default `-createdAt`), `page`, `limit`. Each has a description and an example.
- **Partial updates:** `PUT` bodies accept any subset of fields; an empty body is a 400. `PATCH` is not used and gives 404.

Banned anti-patterns: returning 200 with an error inside; different envelopes per endpoint; leaking whether an email exists at login; HTML error pages.

## Accessibility Floor

No formal standard is requested. Swagger UI is used as shipped, with the color contrast in DESIGN.md (all text pairs at or above 7:1).

## Key Flows

### Grader verifies the submission (UJ-1)

Protagonist: Noa, teaching assistant.

1. Clones, runs `npm ci`, `npm test`: three suites pass.
2. Runs `npm run seed`, `npm run dev`; opens `http://localhost:3000/api-docs`.
3. Calls `POST /auth/login` with the seeded admin from the README; copies `accessToken`; clicks Authorize.
4. Calls `GET /movies?genre=Drama&sort=-rating`; opens one movie; sees `rating.count` and `rating.average`. **Climax: the requirement "show review count on movie details" is visible in one click.**
5. Posts a review, sees the average change, posts again, gets 409 with a clear message.
6. Failure path: calls `PUT /movies/{id}` without a token, gets 401 "Log in to do this."

### Fan reviews a movie (UJ-3)

Protagonist: Dana, movie fan.

1. `POST /auth/register` → 201 with the user, then `POST /auth/login` → 200 with `accessToken` and `refreshToken`.
2. `POST /movies/{movieId}/reviews` with rating 4 and text → 201.
3. `GET /movies/{movieId}` → `rating.count` up by one, new average.
4. `PUT /reviews/{id}` with rating 5 → 200; average updates again.
5. Failure paths: rating 6 → 400 with `details[0].path = "rating"`; second review → 409.

### Admin moderates (UJ-5)

Protagonist: Avi, admin.

1. Logs in as admin; deletes an abusive review → 204; movie rating updates.
2. `PUT /users/{id}/role` to `admin` → 200.
3. `DELETE /users/{id}` for a spam account → 204; that user's reviews are gone and affected ratings are correct.
4. Failure path: a regular user calls `GET /users` → 403.

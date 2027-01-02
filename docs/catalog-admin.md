# Catalog and administration

This page covers the movie routes, the admin user routes, the `MovieRatings`
port, the seed script and CI. Every rule below is pinned by a test in `src/tests/movie.test.ts`,
`src/tests/unit/movie_schemas.test.ts`, `src/tests/integration/movie_service.test.ts` or
`src/tests/integration/seed.test.ts`.

## Routes

| Method | Path               | Who            | Answer                                                                 |
| ------ | ------------------ | -------------- | ---------------------------------------------------------------------- |
| GET    | `/movies`          | Anyone         | 200, a page of movies (filters below)                                  |
| POST   | `/movies`          | Member (token) | 201, the stored movie; `createdBy` is the caller                       |
| GET    | `/movies/{id}`     | Anyone         | 200, the movie with `ratingCount`, `averageRating` and `aspectSummary` |
| PATCH  | `/movies/{id}`     | Creator, admin | 200, the updated movie                                                 |
| DELETE | `/movies/{id}`     | Creator, admin | 204; the movie's reviews are deleted too                               |
| GET    | `/users`           | Admin          | 200, a page of users, oldest first, no secrets                         |
| PUT    | `/users/{id}/role` | Admin          | 200, the user with the new role (`user` or `admin`)                    |
| DELETE | `/users/{id}`      | Admin          | 204; their reviews are deleted and the ratings recomputed              |

Errors are `{ "status": "fail", "message": "..." }`: 400 for invalid input or a malformed id;
409 for a duplicate movie; 404 for an unknown movie or user; 401 and 403 come from `authenticate` and
`authorize('admin')`. A route line lists `authenticate`, `validate(...)`, `authorize('admin')`
and the handler in that order, so a malformed id is a 400 before the role is checked.

## Decisions

- **Movie fields.** `title` (1 to 200 characters), `releaseYear` (whole number from 1888 to five
  years from now), `genres` (1 to 5 different ones of the fixed list in `src/contracts/dto.ts`), `director`
  (1 to 100), `actors` (up to 50 names, optional) and `description` (up to 2000, optional). Text
  is trimmed. Fields the client may not set (`createdBy`, `ratingCount`, `ratingSum`,
  `averageRating`) are dropped from the body.
- **Duplicates.** A movie is a duplicate when another movie has the same title, in any case, and
  the same release year (the unique index in `movie_model.ts`). Creating or renaming onto one is
  a 409 "A movie with this title and year already exists." The same title in another year is fine
  (remakes).
- **Who can change a movie.** Any member can add one. Only its creator or an admin can update or
  delete it; anyone else gets a 403.
- **Partial updates.** `PATCH /movies/{id}` takes any subset of the create fields; an empty body is
  a 400.
- **Delete cascade.** Deleting a movie deletes its reviews through the `ReviewCascade` port.
  Deleting a user deletes the user and then their reviews, and each affected movie's count and
  average are recomputed by the same port. A deleted user's tokens stop working at once.
- **Search and filters (`GET /movies`).** All optional and combinable:
  - `title`, `director`, `actor`: part of the text, any case. Regex characters are escaped, so
    `?title=.*` matches only a title that contains `.*` (AD-13).
  - `genre`: one of the genres.
  - `year`, `yearFrom`, `yearTo`: exact year or an inclusive range.
  - `minRating`: average rating at least this (1 to 5). Movies with no reviews have no average and
    are left out by this filter.
  - `sort`: `title`, `releaseYear`, `rating` or `createdAt`; a leading `-` is descending. The
    default is `-createdAt` (newest first). Ties are broken by `_id`.
  - `page` (from 1) and `limit` (20 by default, at most 100). The answer is
    `{ data, meta: { page, limit, total, totalPages } }`; `GET /users` pages the same way.
- **Ratings.** `ratingCount`, `ratingSum` and `averageRating` are stored on the movie and change
  only through the `MovieRatings` port, which the review code calls. The implementation
  (`src/services/movie_service.ts`) updates the totals and the average in one atomic pipeline
  update, so concurrent reviews never lose a change, and a missing movie is a no-op.
- **Roles.** Registration always gives `user`. An admin can promote or demote any other
  user with `PUT /users/{id}/role`; the new role applies on the next request, because
  `authenticate` reads the role from the database each time. An admin cannot delete their own
  account or remove their own admin role (403), so they cannot lock themselves out by mistake.

## Seed data

```bash
cp .env.example .env    # then set MONGO_URI, the two secrets, ADMIN_EMAIL and ADMIN_PASSWORD
npm run seed
```

The seed script (`scripts/seed.ts`, which runs `scripts/seed_database.ts`) creates the admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, a
demo member (`member@example.com`, password `Member123`), six movies and six reviews. It never
builds the app, so it registers the ports itself; reviews go through the reviews
controller's rule, so the rating totals are correct. Running it again keeps what exists, adds
nothing twice, and sets the admin's role back to `admin`.

## CI

`.github/workflows/ci.yml` runs on every push to `main` or `assignment-2` and on every pull request: it starts MongoDB
8 as a service (the tests use `mongodb://localhost:27017/movie-reviews-test` from `.env.test`),
then runs `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck` and `npm test`, (which fails under 90% coverage) and uploads the coverage
report.

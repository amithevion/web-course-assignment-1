# Movie Reviews API

A REST API for a movie catalog with reviews, ratings and user permissions. Built with Node.js, Express, TypeScript, MongoDB (Mongoose), JWT and Swagger, and tested with Jest and supertest.

Authors: Amit Hevion and Lihi Paniri.

## Run it

You need Node.js 22.12 or newer and [MongoDB Community](https://www.mongodb.com/docs/manual/installation/) running on `localhost:27017` (or `docker run -d -p 27017:27017 mongo:8`).

```bash
git clone https://github.com/amithevion/web-course-assignment-1 movie-reviews-api
cd movie-reviews-api
npm ci
cp .env.example .env    # then fill in the values below
npm run seed            # optional: an admin, a demo member, sample movies and reviews
npm run devstart        # development; npm start runs the compiled server
```

The API runs on `http://localhost:3000` and Swagger UI on `http://localhost:3000/api-docs`.

| Variable in `.env`                             | Meaning                                                 |
| ---------------------------------------------- | ------------------------------------------------------- |
| `MONGO_URI`                                    | MongoDB connection string                               |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`  | Two different secrets, each from `openssl rand -hex 64` |
| `TOKEN_EXPIRATION`, `REFRESH_TOKEN_EXPIRATION` | Token lifetimes, for example `15m` and `7d`             |
| `PORT`                                         | HTTP port, 3000 by default                              |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                | The admin account that `npm run seed` creates           |

## Test it

```bash
npm test
```

This runs the unit, integration and API tests and prints the coverage. MongoDB must be running. The tests use the values in `.env.test` and clear their own database, `movie-reviews-test`. `npm run lint` and `npm run typecheck` check the code.

## API

Log in with `POST /auth/login` and send the access token as `Authorization: Bearer <token>`. In Swagger UI, click **Authorize** and paste the token. The two refresh-token routes take the refresh token in the same header.

| Method | Path                 | Who can call it | What it does                                                                   |
| ------ | -------------------- | --------------- | ------------------------------------------------------------------------------ |
| GET    | `/`                  | Public          | The text `Movie Reviews API`                                                   |
| GET    | `/health`            | Public          | Service status and database state (503 when the database is down)              |
| POST   | `/auth/register`     | Public          | Create an account; 200 with the saved user and no token                        |
| POST   | `/auth/login`        | Public          | Log in; 200 with `accessToken` and `refreshToken`                              |
| POST   | `/auth/refreshToken` | Refresh token   | Swap a refresh token for a new pair (single use); failures are 400             |
| POST   | `/auth/logout`       | Refresh token   | Invalidate one refresh token; 200 with an empty body; failures are 403         |
| GET    | `/users/me`          | Logged-in user  | The caller's profile                                                           |
| DELETE | `/users/me`          | Logged-in user  | Delete the caller's account and reviews; 403 for an admin                      |
| GET    | `/reviews`           | Public          | Reviews, newest first; filter with `?movie=<id>` and `?user=<id>`              |
| POST   | `/reviews`           | Logged-in user  | Review a movie (body `{ movie, rating, text }`; one per user, 400 on a second) |
| GET    | `/reviews/{id}`      | Public          | One review                                                                     |
| PUT    | `/reviews/{id}`      | Owner or admin  | Edit rating or text                                                            |
| DELETE | `/reviews/{id}`      | Owner or admin  | Delete a review; 204, and the movie's totals follow                            |
| GET    | `/api-docs`          | Public          | Swagger UI (redirects to `/api-docs/`)                                         |
| GET    | `/api-docs.json`     | Public          | The OpenAPI document                                                           |
| GET    | `/movies`            | Public          | Search and filter the catalog (plain array, query parameters)                  |
| POST   | `/movies`            | Logged-in user  | Add a movie                                                                    |
| GET    | `/movies/{id}`       | Public          | Movie document with `ratingCount` and `averageRating`                          |
| PUT    | `/movies/{id}`       | Owner or admin  | Edit a movie                                                                   |
| DELETE | `/movies/{id}`       | Owner or admin  | Delete a movie and its reviews                                                 |
| GET    | `/users`             | Admin           | List users (plain array)                                                       |
| PUT    | `/users/{id}/role`   | Admin           | Change a user's role                                                           |
| DELETE | `/users/{id}`        | Admin           | Delete a user and their reviews                                                |

Errors look like `{ "status": "fail", "message": "..." }`. The exceptions are a missing token (401) and an invalid or expired one (403), which answer in plain text. [`request.rest`](request.rest) has a ready request for every route.

## Design decisions

- **Permissions.** Reading movies and reviews is public. Adding needs a login. Only the creator or an admin can change or delete a movie or a review, and only an admin manages users. Registration always gives the role `user`.
- **Reviews.** One review per user per movie, with a whole-number rating from 1 to 5 and a text.
- **Ratings.** Each movie stores its review count and average, updated with every review change.
- **Deletes.** Deleting a movie deletes its reviews. Deleting a user deletes their reviews and corrects the ratings; the movies they added stay. Members can delete their own account, but an admin cannot delete or demote themselves.
- **Tokens.** A refresh token works once. If a used one is sent again, it is treated as stolen and all of that user's refresh tokens are cancelled.

More on movies, search and the admin routes: [`docs/catalog-admin.md`](docs/catalog-admin.md). Steps for a full demo: [`docs/demo-script.md`](docs/demo-script.md).

## Project structure

```text
src/
  routes/        URL routing and Swagger registration
  controllers/   request handling, on top of a generic BaseController
  services/      shared logic: tokens, users, ratings
  models/        Mongoose schemas
  schemas/       input validation (zod)
  common/        middleware and helpers
  contracts/     shared types and interfaces
  docs/          the OpenAPI document and the Swagger theme
  tests/         API tests, with unit/ and integration/ beside them
scripts/         the seed script
```

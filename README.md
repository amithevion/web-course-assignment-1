# Movie Reviews API

A REST API for a movie catalog with reviews, ratings and user permissions. Built with Node.js, Express, TypeScript, MongoDB (Mongoose), JWT and Swagger, and tested with Jest and supertest.

Authors: Amit Hevion and Lihi Paniri.

## Run it

You need Node.js 22.15 or a later 22, or Node.js 24 or newer, and [MongoDB Community](https://www.mongodb.com/docs/manual/installation/) running on `localhost:27017` (or `docker run -d -p 27017:27017 mongo:8`).

```bash
git clone -b assignment-2 https://github.com/amithevion/movie-reviews movie-reviews-api
cd movie-reviews-api
npm ci
cp .env.example .env    # then fill in the values below
npm run seed            # optional: an admin, a demo member, sample movies and reviews
npm run devstart        # development; npm start runs the compiled server
```

The reviews are analysed by a local model; [set it up](#analyse-the-reviews) or set `REVIEW_ANALYZER=rules` in `.env` to go without one.

The server stops at startup with the names of any missing required variables. It also refuses the example secrets, one secret for both kinds of token, an unsupported `REVIEW_ANALYZER`, `LLM_PROVIDER` or `LLM_TIMEOUT_MS`, one Langfuse key without the other, and a `LANGFUSE_BASE_URL` that is not http or https. `PORT` and the five review analysis settings are optional, and only the seed uses the `ADMIN_` ones.

The API runs on `http://localhost:3000` and Swagger UI on `http://localhost:3000/api-docs`.

| Variable in `.env`                             | Meaning                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| `MONGO_URI`                                    | MongoDB connection string                                                 |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`  | Two different secrets, each from `openssl rand -hex 64`                   |
| `TOKEN_EXPIRATION`, `REFRESH_TOKEN_EXPIRATION` | Token lifetimes, for example `15m` and `7d`                               |
| `PORT`                                         | HTTP port, 3000 by default                                                |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                | The admin account that `npm run seed` creates                             |
| `REVIEW_ANALYZER`                              | Review analysis version: `rules`, `llm-basic` or `llm-improved` (default) |
| `LLM_PROVIDER`                                 | Where the model runs; `ollama`, the default, is the only one              |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL`              | `http://127.0.0.1:11434` and `llama3.1:8b` by default                     |
| `LLM_TIMEOUT_MS`                               | Time limit of one model call in ms, 240000 by default; never over 300000  |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`   | Optional; with both, the analyses are traced (see below)                  |
| `LANGFUSE_BASE_URL`                            | `https://cloud.langfuse.com` by default                                   |

## Analyse the reviews

Each saved review is analysed in the background: aspects with quotes, spoiler and rating mismatch. The save answers at once with the analysis as `pending`, and a later `GET` shows the result. `GET /movies/{id}` adds up what the analysed reviews say about each aspect.

**Set up the model.** Install [Ollama](https://ollama.com/download), make sure it runs (`ollama serve` if it does not), and get the model once:

```bash
ollama pull llama3.1:8b
```

**Choose a version** with `REVIEW_ANALYZER` in `.env`:

| Version        | How it works                                       | Needs Ollama |
| -------------- | -------------------------------------------------- | ------------ |
| `rules`        | Rules and keywords, in English only                | No           |
| `llm-basic`    | One model call with a basic prompt                 | Yes          |
| `llm-improved` | The same call with three examples; the default now | Yes          |

After a change, restart the server and run `npm run reanalyze`: it marks the reviews of other versions, and a running server finds them within 30 seconds. For quick checks on a slow computer, pull `gemma3:4b` and set `OLLAMA_MODEL` to it.

When the model is down or gives an invalid answer, the review is still saved and its analysis is `failed`. The author or an admin can run it again with `POST /reviews/{id}/analysis`.

The decisions behind it are in [`docs/review-analysis.md`](docs/review-analysis.md), and the comparison of the versions is in the [report](docs/comparison-report.md) (in Hebrew).

## Test it

```bash
npm test
```

This runs the unit, integration and API tests and prints the coverage. MongoDB must be running, and Ollama is not needed: the tests use a mock of the model. The tests use the values in `.env.test` and clear their own database, `movie-reviews-test`. Coverage under 90% fails the run. `npm run lint`, `npm run format:check` and `npm run typecheck` check the code.

## Compare the versions

`npm run eval` runs the versions on the labelled reviews in `eval/dataset/`, prints one table and writes the raw results to `eval/results/`. It needs no MongoDB, and for the two model versions Ollama with the model.

```bash
npm run eval -- --dataset dev                    # all versions on the dev set
npm run eval -- --dataset dev --versions rules   # one version, no model needed
npm run eval -- --dataset test                   # the comparison on the test set
```

`--dataset` is `dev` (default) or `test`, `--versions` is a comma-separated list (default: all), and `--limit N` runs only the first N reviews, without the gate. Only all versions on all reviews write `<dataset>.json`; other runs write a file with `-only-` or `-limit` in its name, which Git ignores.

**Windows.** PowerShell may drop the `--`, so write it in quotes: `npm run eval "--" --dataset dev`. If the `--` gets lost, npm keeps the options: the command then stops with a message, or, for `--versions`, npm only prints version numbers. For a quick check with the small model, in PowerShell:

```powershell
ollama pull gemma3:4b
$env:OLLAMA_MODEL = "gemma3:4b"
npm run eval "--" --dataset dev --limit 2
Remove-Item Env:OLLAMA_MODEL   # back to the model of .env or the default
```

**Long runs.** A full test run is 240 model calls, which takes hours without a GPU: keep the computer plugged in and stop it from sleeping. Every run is saved as soon as it ends. After a stop, a crash or Ctrl+C, run the same command again and only the missing runs are done; keep the `.runs.jsonl` files in `eval/results/` until then. A saved run is reused for the same review text, prompt, model and call settings. The quote check is not among them: after changing it, delete those files. Commit the `<dataset>.json` of a full run. `Gate failed` at the end means that a version misses a threshold of `eval/thresholds.json`; it is a result, and there is no need to run again.

## Judge the spoiler reasons

Code scores every field of an analysis but one: the reason of a spoiler is free text. After `npm run eval`, this command asks a local model of another family whether every plot detail that each reason names is stated in the review. It runs no analyzer.

```bash
ollama pull gemma3:4b
npm run eval:reasons -- --dataset dev            # or test; in PowerShell: "--"
```

To check the judge, set each `supported` in `eval/results/dev.reasons.json` to `true` or `false`, without looking at the verdicts in `dev.judge.json`, and run the command again. The form says what the question means. Until every reason has an answer, the command prints only how many were judged, as the shares would give the verdicts away; then it prints the share of supported reasons of each version and how often the judge agrees with you. No such check has been done yet. A saved verdict is not asked again; commit both files. `JUDGE_MODEL` picks another judge. The judge never changes which version wins.

## Trace the analyses

Tracing is off. To turn it on, make a project in [Langfuse Cloud](https://cloud.langfuse.com) and put its two keys in `.env`:

```bash
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_BASE_URL=https://cloud.langfuse.com   # the address of your project's region
```

Each analysis then shows as one trace named `review-analysis`, with a child for each model call. A trace holds the version, model, prompt version, times, token counts, attempts, rejected quotes and the error code, and never the text of a review, a prompt, an answer, a quote or an error message. The environment of a trace is `server` or `evaluation`, so that `npm run eval` is told apart; it sends what is left before it ends. If Langfuse does not answer or refuses the keys, one line is logged and the analyses go on.

## API

Log in with `POST /auth/login` and send the access token as `Authorization: Bearer <token>`. In Swagger UI, click **Authorize** and paste the token. `POST /auth/refresh-token` and `POST /auth/logout` take the refresh token in the body instead: `{ "refreshToken": "..." }`.

| Method | Path                     | Who can call it  | What it does                                                                                      |
| ------ | ------------------------ | ---------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/`                      | Public           | The text `Movie Reviews API`                                                                      |
| GET    | `/health`                | Public           | Service status and database state (503 when the database is down)                                 |
| POST   | `/auth/register`         | Public           | Create an account; 201 with the saved user and no token; 409 for a taken email                    |
| POST   | `/auth/login`            | Public           | Log in; 200 with `accessToken` and `refreshToken`; 401 for a wrong email or password              |
| POST   | `/auth/refresh-token`    | Refresh token    | Swap a refresh token for a new pair (single use); 401 if it is not valid                          |
| POST   | `/auth/logout`           | Refresh token    | Invalidate one refresh token; 204; 401 if it is not valid                                         |
| GET    | `/users/me`              | Logged-in user   | The caller's profile                                                                              |
| DELETE | `/users/me`              | Logged-in user   | Delete the caller's account and reviews; 403 for an admin                                         |
| GET    | `/reviews`               | Public           | Reviews, newest first, in pages; filter with `?movie=<id>` and `?user=<id>`                       |
| POST   | `/reviews`               | Logged-in user   | Review a movie (body `{ movie, rating, text }`; one per user, 409 on a second)                    |
| GET    | `/reviews/{id}`          | Public           | One review                                                                                        |
| PATCH  | `/reviews/{id}`          | Author           | Edit rating or text                                                                               |
| POST   | `/reviews/{id}/analysis` | Author or admin  | Run a failed analysis again: 202, or 409 when it is done                                          |
| DELETE | `/reviews/{id}`          | Author or admin  | Delete a review; 204, and the movie's totals follow                                               |
| GET    | `/api-docs`              | Public           | Swagger UI (redirects to `/api-docs/`)                                                            |
| GET    | `/api-docs.json`         | Public           | The OpenAPI document                                                                              |
| GET    | `/movies`                | Public           | Search and filter the catalog, in pages                                                           |
| POST   | `/movies`                | Logged-in user   | Add a movie; 409 for the same title and year                                                      |
| GET    | `/movies/{id}`           | Public           | Movie with `ratingCount`, `averageRating` and `aspectSummary`, the counts of its analysed reviews |
| PATCH  | `/movies/{id}`           | Creator or admin | Edit some or all fields of a movie                                                                |
| DELETE | `/movies/{id}`           | Creator or admin | Delete a movie and its reviews                                                                    |
| GET    | `/users`                 | Admin            | List users, in pages                                                                              |
| PUT    | `/users/{id}/role`       | Admin            | Change a user's role                                                                              |
| DELETE | `/users/{id}`            | Admin            | Delete a user and their reviews                                                                   |

The three lists take `?page=` (from 1) and `?limit=` (20 by default, 100 at most) and answer `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`.

A 201 has a `Location` header with the address of the new resource. Every error is JSON: `{ "status": "fail", "message": "..." }`.

| Status   | When                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------- |
| 400      | The input is invalid                                                                              |
| 401      | No token, a bad or expired token, or a wrong email or password (with a `WWW-Authenticate` header) |
| 403      | Logged in, but not allowed                                                                        |
| 404      | The resource or the route does not exist                                                          |
| 409      | A duplicate: email, movie or review                                                               |
| 413      | The request body is over 100 KB or has over 1,000 form fields                                     |
| 415      | The encoding or charset of the body is not supported                                              |
| 429      | Too many failed logins                                                                            |
| 500, 503 | A server error, or the database is down                                                           |

[`request.rest`](request.rest) has a ready request for every route.

## Design decisions

- **Permissions.** Reading movies and reviews is public. Adding needs a login. The creator of a movie or an admin can change or delete it. Only the author can edit a review; an admin can delete it but not rewrite it. Only an admin manages users. Registration always gives the role `user`.
- **Reviews.** One review per user per movie, with a whole-number rating from 1 to 5 and a text.
- **Ratings.** Each movie stores its review count and average, updated with every review change.
- **Deletes.** Deleting a movie deletes its reviews. Deleting a user deletes their reviews and corrects the ratings; the movies they added stay. Members can delete their own account, but an admin cannot delete or demote themselves.
- **Tokens.** A refresh token works once. The database keeps only its SHA-256 hash. If a used one is sent again, it is treated as stolen and all of that user's refresh tokens are cancelled.
- **Failed logins.** After 10 failed logins from one IP address within 15 minutes, further tries get a 429 until the window ends. The count is kept in memory, so a restart clears it.
- **Updates.** `PATCH` changes only the fields that are sent. A role is one value that is replaced whole, so it is a `PUT`.

More on movies, search and the admin routes: [`docs/catalog-admin.md`](docs/catalog-admin.md).

## Project structure

```text
src/
  routes/        URL routing and Swagger registration
  controllers/   request handling, on top of a generic BaseController
  services/      shared logic: tokens, users, ratings
  analyzers/     the versions of the review analysis
  llm/           the client of the local model
  tracing/       the spans of an analysis, sent to Langfuse when its keys are set
  models/        Mongoose schemas
  schemas/       input validation (zod)
  common/        middleware and helpers
  contracts/     shared types and interfaces
  docs/          the OpenAPI document and the Swagger theme
  tests/         API tests, with unit/ and integration/ beside them
scripts/         the seed script, and the re-analysis script
eval/            the evaluation of the analysis versions: npm run eval and eval:reasons
```

## License

[ISC](LICENSE)

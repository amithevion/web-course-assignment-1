# Demo script

Use this for the required video. Say each expected result out loud.

Setup: MongoDB running, `.env` created, then `npm run devstart` in one terminal. In another terminal:

```bash
BASE=http://localhost:3000
```

## Part 0: tests and quality (about 1 minute)

1. Run `npm test` and show the three suites passing, which also prints the line coverage of `src/`.
2. Run `npm run lint`, `npm run format:check` and `npm run typecheck`; all exit 0.

## Part 1: accounts, tokens and errors

3. Index and health: `curl -s $BASE/` prints `Movie Reviews API`; `curl -s $BASE/health` gives `{"status":"ok","database":"connected"}`.
4. Register: `curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"name":"Dana","email":"dana@example.com","password":"Passw0rd!x"}'` gives 201 with the stored user document (`_id`, role `user`, `__v`, no password hash) and no token: register only creates the account.
5. Duplicate: run the same command again. Expect 409 `{"status":"fail","message":"user already registered"}`.
6. Validation: register with `"password":"short"`. Expect 400 `{"status":"fail","message":...}` that says the password rule.
7. Login and keep both tokens (`accessToken` lasts 15 minutes, `refreshToken` 7 days):

   ```bash
   LOGIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"dana@example.com","password":"Passw0rd!x"}')
   field() { node -pe "JSON.parse(require('fs').readFileSync(0, 'utf8')).$1"; }
   ACCESS=$(echo "$LOGIN" | field accessToken)
   REFRESH=$(echo "$LOGIN" | field refreshToken)
   ```

8. Wrong password: login with another password. Expect 401 `bad email or password` (the same message as for an unknown email). After 10 failed logins in 15 minutes the answer is 429, so do not repeat it too often.
9. Profile with the access token: `curl -s $BASE/users/me -H "Authorization: Bearer $ACCESS"` gives the user document. Without the header: 401 `{"status":"fail","message":"Unauthorized"}`. With a broken token (`Bearer abc`): 401 with the message `jwt malformed`. Add `-i` to show the `WWW-Authenticate` header.
10. My reviews: `curl -s "$BASE/reviews?user=<_id from step 4>"` gives `{"data":[],"meta":{"page":1,"limit":20,"total":0,"totalPages":0}}`.
11. Refresh: keep the old token (`OLD=$REFRESH`), then `curl -s -X POST $BASE/auth/refresh-token -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$OLD\"}"` gives 200 with a new `accessToken` and `refreshToken` (set `ACCESS` and `REFRESH` from the response as in step 7). Without `refreshToken` in the body: 400 `Refresh token is required.` A refresh token works once.
12. Reuse: send `$OLD` to `/auth/refresh-token` again. Expect 401 `invalid request`. The server treats a used token as stolen and clears all of Dana's refresh tokens, so sending the newest `$REFRESH` now gives 401 too.
13. Logout: log in again (step 7), then `curl -s -i -X POST $BASE/auth/logout -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$REFRESH\"}"` gives 204 with no body. Sending the same token to `/auth/refresh-token` gives 401, and so does sending it to `/auth/logout` again (reuse clears all of the user's refresh tokens). The access token still works until it expires.
14. Edge paths: `curl -s $BASE/reviews/abc` gives 400 `id must be a valid id.`; `curl -s $BASE/nope` gives 404 in the same `{status, message}` shape; `curl -s $BASE/api/v1/health` is a 404, because there is no `/api/v1` prefix.

## Part 2: Swagger UI

15. Open `http://localhost:3000/api-docs` (it redirects to `/api-docs/`). Point out the themed page, the tags in order (System, Auth, Movies, Reviews, Users) and the lock icons on protected operations. The Movies tag lists the five movie routes. `curl -s localhost:3000/api-docs.json` returns the same document the page loads.
16. Click Authorize, paste the value of `$ACCESS` (step 7), without the word `Bearer`, into the `bearerAuth` box, then open `GET /users/me`, click Try it out and Execute: 200 with Dana's profile. Reload the page: the lock is open again and Authorize is needed once more, because Swagger UI does not keep the token across reloads. The same requests, one per route, are in `request.rest`.

## Part 3: catalog, reviews and administration

17. Seed: stop the server, run `npm run seed`, then `npm run devstart` and open `http://localhost:3000/api-docs` again. The Movies tag now lists its five routes.
18. Log in as the seeded admin (`ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`) with `POST /auth/login`, copy `accessToken`, click Authorize and paste it.
19. Browse: `GET /movies?genre=Drama&limit=2` (one page in `data`, the totals in `meta`). Open one movie with `GET /movies/{id}` and show `ratingCount` and `averageRating`. Copy that movie's `_id` as `MOVIE`.
20. Review as Dana (curl or Swagger with Dana's access token): `curl -s -X POST $BASE/reviews -H "Authorization: Bearer $ACCESS" -H 'Content-Type: application/json' -d "{\"movie\":\"$MOVIE\",\"rating\":4,\"text\":\"Great pacing.\"}"` gives 201 with the stored review. List the movie's reviews with `curl -s "$BASE/reviews?movie=$MOVIE"`. Read the movie again: the count is up by one and the average changed.
21. One review per movie: send the same request again. Expect 409 "You have already reviewed this movie."
22. Validation: send `"rating":6`. Expect 400 "Rating must be a whole number from 1 to 5."
23. Edit: `PATCH $BASE/reviews/{id}` with `{"rating":5}` gives 200; the movie's average updates again.
24. Permissions: with no token, `PATCH $BASE/movies/{id}` gives 401 `Unauthorized`. With Dana's access token on a movie she did not create, expect 403. With Dana's access token, `GET $BASE/users` gives 403.
25. Moderation as admin: `PATCH $BASE/reviews/{id}` on Dana's review gives 403, because only the author edits a review. Delete Dana's review with `DELETE $BASE/reviews/{id}` (204) and show the rating drop back. Promote a user with `PUT $BASE/users/{id}/role`, then delete a spam account with `DELETE $BASE/users/{id}` (204). Show that its reviews are gone and the affected movies' counts and averages are correct.
26. Finish by showing the commit history (`git log --oneline`).

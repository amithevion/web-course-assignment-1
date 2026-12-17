- source_plan: `_bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-visitors-register-and-log-in-plan.md`
  summary: Health is served at both `/health` and `/api/v1/health`, which Half B's docs-parity test must treat as one documented path `/health`.
  evidence: The OpenAPI path is `/health` (server URL `/api/v1`), while the Express route table lists the health route twice; confirm with the partner when the parity test is written.
  status: resolved
  resolution: Story 1.4 (`story-graders-explore-the-api-in-swagger`) wrote the parity check in `src/docs/route-parity.ts`. It treats `/health` at the root and under `/api/v1` as one documented path `/health` and accepts only `GET /health` as a root twin. `tests/unit/docs-parity.test.ts` and `tests/api/docs-parity.test.ts` cover it. Half A owns it since pair contract 3.4, so there is nothing left to confirm with the partner.

- source_plan: `_bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-members-stay-signed-in-with-refresh-tokens-plan.md`
  summary: `User.refresh_tokens` only shrinks when a token is rotated, logged out or cleared, so expired tokens of devices that never come back stay in the array.
  evidence: Lecture 02 A stores every valid refresh token and removes none by age; each login adds one entry of about 300 bytes. An expired token is useless (refresh answers 401 on its signature check), so this costs space only. A prune of expired entries on login, or a cap per user, would settle it; a cap would sign out the oldest device, so it needs a product decision.
  status: resolved
  resolution: Improvement round 1 of story 1.6. Login drops expired refresh tokens and caps the array at 10 (`MAX_REFRESH_TOKENS`, `$push` with `$each` and `$slice: -10`), so an eleventh device signs out the least recently issued or rotated token (improvement round 2: rotation appends the new token at the end). Rotation drops expired tokens too. Tests in `src/tests/integration/refresh-token-store.test.ts` and `src/tests/api/auth-login.test.ts`.
- source_plan: `_bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-members-stay-signed-in-with-refresh-tokens-plan.md`
  summary: Two refreshes with one token at once can leave the winner's new refresh token stored after the loser's clear, or wiped by it.
  evidence: Rotation is one atomic `$pull` and exactly one request wins, as lecture 02 A and the story require. The loser then clears all tokens while the winner pushes its new one; the order of those two writes is not fixed. Either outcome is safe (at most one session continues, or none), and a client that sent the same token twice has to log in again in the worst case. Making pull-and-push one pipeline update would remove the gap.
  status: resolved
  resolution: Improvement round 1 of story 1.6. Rotation is one atomic `findOneAndUpdate` (a pipeline update since improvement round 2), so a loser can only clear after the winner wrote and the stored tokens always end empty. `src/tests/api/auth-refresh.test.ts` pins that end state.

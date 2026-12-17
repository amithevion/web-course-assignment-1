- source_plan: `_bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-visitors-register-and-log-in-plan.md`
  summary: Health is served at both `/health` and `/api/v1/health`, which Half B's docs-parity test must treat as one documented path `/health`.
  evidence: The OpenAPI path is `/health` (server URL `/api/v1`), while the Express route table lists the health route twice; confirm with the partner when the parity test is written.
  status: resolved
  resolution: Story 1.4 (`story-graders-explore-the-api-in-swagger`) wrote the parity check in `src/docs/route-parity.ts`. It treats `/health` at the root and under `/api/v1` as one documented path `/health` and accepts only `GET /health` as a root twin. `tests/unit/docs-parity.test.ts` and `tests/api/docs-parity.test.ts` cover it. Half A owns it since pair contract 3.4, so there is nothing left to confirm with the partner.

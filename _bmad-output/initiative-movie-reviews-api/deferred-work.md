- source_plan: `_bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/tickets/story-visitors-register-and-log-in-plan.md`
  summary: Health is served at both `/health` and `/api/v1/health`, which Half B's docs-parity test must treat as one documented path `/health`.
  evidence: The OpenAPI path is `/health` (server URL `/api/v1`), while the Express route table lists the health route twice; confirm with the partner when the parity test is written.

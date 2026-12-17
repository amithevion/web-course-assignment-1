---
id: 4
type: story
title: "Graders explore and try the API in Swagger UI"
parent: epic-foundation-and-accounts
covers: [E01-REQ-11, E01-REQ-12]
okrs: [OKR-3]
invariants: [INV-11, INV-12]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
after: [1, 3]
refined: true
hitl: false
risk: medium
---

# Graders explore and try the API in Swagger UI

## Description

A grader opens `/api-docs`, sees every route of both halves grouped by tag in journey order with examples, authorizes once with a token and runs calls from the page; `/api-docs.json` serves the same document, and a docs-parity test fails when any route of either half is undocumented. Moved from the partner to Half A at Amit's request (pair contract 3.4).

## Requirements

- **E01-REQ-11 — Docs served:** The API shall serve Swagger UI at `/api-docs` and the OpenAPI JSON at `/api-docs.json`.
- **E01-REQ-12 (OKR-3) — Docs parity test:** IF a registered route has no matching OpenAPI operation, THEN the docs-parity test shall fail.
- **Document builder:** The docs module shall build one OpenAPI 3 document from `openApiRegistry`.
- **Document info:** The document shall have the title "Movie Reviews API", version `v1`, server URL `/api/v1` and the `bearerAuth` scheme.
- **Description block:** The document description shall give the base URL, how to get a token and a link to the README.
- **Fresh document:** WHEN a client requests `/api-docs.json`, the docs module shall include every operation registered at that time.
- **Tag order:** The document shall list the tags System, Auth, Movies, Reviews and Users in that order.
- **Theme:** The Swagger UI page shall apply the DESIGN.md colors as one `customCss` string.
- **Theme details:** The theme shall hide the Swagger logo and URL box and keep the default method colors.
- **Page options:** The Swagger UI page shall set `customSiteTitle` to "Movie Reviews API" and `persistAuthorization` to true. (Superseded by story 1.7: `persistAuthorization` is now false.)
- **Offline page:** The Swagger UI page shall load no external fonts, images or scripts.
- **Examples test:** IF a documented operation lacks a success response example, THEN the examples test shall fail.
- **Body examples:** IF a documented operation with a request body lacks a request example, THEN the examples test shall fail.
- **Parity scope:** The docs-parity test shall compare every Express route of the built app under `/api/v1` with the document.
- **Parity exceptions:** The docs-parity test shall accept the `/health` double mount and ignore the docs routes.
- **Parity reverse:** IF a documented operation has no Express route, THEN the docs-parity test shall fail.
- **Docs open:** The docs routes shall accept requests without a token.
- **Docs unlisted:** The OpenAPI document shall not list the docs routes.
- **Ownership update:** The pair contract version 3.4 shall assign the docs routes, `src/docs/` and the docs tests to Half A.
- **README update:** The README shall show Swagger UI as Half A work that runs today.
- **README test:** The README-map test shall expect 12 Half A routes and 8 Half B routes.

## Invariants & Boundaries

- Binding invariants: `INV-11` (Docs parity), `INV-12` (Hermetic tests)
- Must not change: behavior delivered by earlier stories; their tests stay green. `src/app.ts` already mounts `docsRouter` at the root; do not change the mount.
- Boundary: Half B's routers stay empty; do not document or implement movie or admin routes. The parity test must pass today and keep passing when Half B adds documented routes.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-11 | GET /api-docs/ (follow redirect) | 200 HTML with Swagger UI and the title "Movie Reviews API" | API test |
| E01-REQ-11 | GET /api-docs.json | 200 JSON, `openapi` starts with "3.", has `/auth/register`, `/reviews/{id}` and `components.securitySchemes.bearerAuth` | API test |
| Fresh document | Test registers an extra route with defineRoute after app build, then GET /api-docs.json | New path present | API test |
| Tag order | GET /api-docs.json | `tags` names in order System, Auth, Movies, Reviews, Users | API test |
| Theme / offline | GET the Swagger UI page and its init script | customCss holds the DESIGN.md colors; no `http://` or `https://` asset URLs other than the page's own | API test |
| E01-REQ-12 | Current app | Parity test passes | API test |
| E01-REQ-12 | A test route added to an Express router without defineRoute | Parity check reports it | Unit test of the parity function |
| Parity reverse | An OpenAPI operation with no Express route | Parity check reports it | Unit test of the parity function |
| Examples | Every operation in the document | Has request example where it has a body and a 2xx response example | API test |
| Docs not under auth | GET /api-docs.json without a token | 200 | API test |
| README | readme-map test | 12 Half A routes, 8 Half B routes; A-10 cites the parity test | Unit test |

Verify: `npm run dev` then open `/api-docs`: themed Swagger UI lists every Half A route in tag order, Authorize with a token from `POST /auth/login` works, and "Try it out" on `GET /users/me` returns 200; `npm test` passes.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-foundation-and-accounts/epic-foundation-and-accounts.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#interaction-primitives
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-2, AD-11, AD-15)
- contract — _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md

## Notes

- Decision: 2026-12-17 — Amit asked to take Swagger UI into Half A. The split becomes 12 routes (Half A) and 8 (Half B); Half B keeps movies, admin users, seed and CI.
- The docs module owns no Mongo access. It reads only `openApiRegistry` and the built Express app.
- Express 5 router internals differ from Express 4: read the route stack through `app.router.stack` (or `app._router` fallback) and nested routers' `handle.stack`, and verify against the actual installed version.
- Superseded: 2026-12-17 — story 1.7 sets `persistAuthorization` to false at Amit's request (a real app would not store the token), so Swagger UI no longer keeps the token across reloads. The text above stays as the 1.4 record.

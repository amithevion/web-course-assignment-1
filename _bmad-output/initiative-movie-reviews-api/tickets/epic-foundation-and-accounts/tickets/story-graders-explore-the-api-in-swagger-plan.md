---
title: 'Graders explore and try the API in Swagger UI'
type: feature
ticket: 'story-graders-explore-the-api-in-swagger'
created: '2026-12-17'
status: built
baseline_revision: '5aba6a85bcf9862be184ceda183571984a446a43'
route: full
route_source: pinned
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/DESIGN.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/pair-contract-movie-reviews-api/pair-contract-movie-reviews-api.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-11, E01-REQ-12; OKR-3; INV-11, INV-12 (the story's other clauses: builder, info, description, fresh document, tag order, theme, page options, offline page, examples test, parity scope/exceptions/reverse, docs open, docs unlisted, ownership update, README update, README test)

**Problem:** `docsRouter` is an empty router, so `/api-docs` and `/api-docs.json` answer 404, nothing proves every route is documented (INV-11), and the README still gives Swagger UI to Half B.

**Approach:** `src/docs/` builds one OpenAPI 3 document from `openApiRegistry` on every request, serves it at `/api-docs.json`, and serves a themed, offline Swagger UI at `/api-docs/` that loads that URL. A pure parity function plus an API test over the real app compare Express routes with the document in both directions; an examples test checks every operation. The README and its map test show the 12/8 split.

## Boundaries & Constraints

**Always:** INV-11 (every route documented), INV-12 (no network in tests). The document is built from `openApiRegistry` only; `src/docs/` owns no Mongo access. Docs routes accept requests without a token and are not listed in the document. The parity test passes today and keeps passing when Half B adds routes through `defineRoute`. README claims stay true against the code: Half B's movie and admin routes are still empty.

**Never:** Change behaviour or tests of earlier stories. Change the `docsRouter` mount in `src/app.ts`. Edit Half B folders or implement/document movie or admin routes. Load external fonts, images or scripts. Restyle method colors. Add dependencies.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-11 | UI page | `GET /api-docs/` (and `/api-docs` redirects there) | 200 HTML, title "Movie Reviews API", Swagger UI scripts | no token needed |
| E01-REQ-11 | JSON | `GET /api-docs.json` | 200 JSON, `openapi` 3.x, `/auth/register`, `/reviews/{id}`, `bearerAuth` | none |
| Fresh document | Route added by `defineRoute` after the app was built | `GET /api-docs.json` | New path present | none |
| Tag order | any | `tags` names | System, Auth, Movies, Reviews, Users | none |
| Document info | any | `info`, `servers` | title "Movie Reviews API", version `v1`, server `/api/v1`, description with base URL, token steps, README link | none |
| Theme / offline | UI page and `swagger-ui-init.js` | `customCss` holds DESIGN.md colors; spec URL `/api-docs.json`; `persistAuthorization` true (superseded by story 1.7: now false) | No `http(s)://` URL in the page or init script (XML namespaces excepted) | none |
| E01-REQ-12 | Current app | parity over real app | no undocumented route, no unrouted operation | test fails listing them |
| E01-REQ-12 | Express route with no operation | parity function input | reported as undocumented | — |
| Parity reverse | Operation with no Express route | parity function input | reported as unrouted | — |
| Parity exceptions | `/health` at root and `/api/v1`; `/api-docs*` | parity function input | accepted / ignored | a root route with no `/api/v1` twin is reported |
| Examples | Operation lacks 2xx response, 2xx example, or body example | examples function input | reported with `METHOD path` | — |
| Docs open | `GET /api-docs.json` with no token | — | 200 | — |
| README | readme-map test | README | 12 Half A, 8 Half B routes; A-10 cites parity test | — |

</frozen-after-approval>

## Code Map

- `src/docs/docs.routes.ts` -- empty `docsRouter`, mounted at the root by `src/app.ts` (do not touch app.ts). Fix stale comment; add `/api-docs.json`, `/api-docs` redirect, UI. Routes here are not `defineRoute`'d, so they never enter the document.
- `src/common/openapi/registry.ts` -- `openApiRegistry` (+ `bearerAuth` component); `OpenApiGeneratorV3(openApiRegistry.definitions).generateDocument(...)` takes ~8 ms, so build per request. Request-body examples live on component schemas (`$ref`), responses carry `example` on the media type.
- `node_modules/router` 2.3.0 (under express 5.3.0) -- `app.router.listRoutes()` returns `{path, methods, router}`; mounted routers expose `router` to recurse, `path` is the mount path, GET adds `HEAD`. `@types/express` does not declare it: cast.
- `node_modules/swagger-ui-express` 5.0.1 -- `serveFiles(undefined, opts)` serves swagger-ui-dist assets locally plus a per-instance `swagger-ui-init.js`; `setup(undefined, opts)` renders the page; `opts.swaggerUrl` makes the UI fetch the JSON on load. Page loads only relative assets; the HTML holds only XML namespace `http://` strings. `setup` alone at `/api-docs` breaks relative asset URLs, so redirect `/api-docs` to `/api-docs/`. helmet's default CSP has `upgrade-insecure-requests`, which breaks plain-http localhost in Safari: the docs router sets the helmet default CSP without it.
- `tests/helpers/api.ts` -- `api()`; `tests/unit/route-docs.test.ts` and `tests/unit/readme-map.test.ts` -- conventions; `readme-map.test.ts` asserts 10/10 today.
- `README.md` -- Swagger UI (Half B) section, A-10 row, API overview and pair-split tables, demo script, project structure, intro bullets.
- `tests/unit/module-layering.test.ts` -- must stay green; `src/docs/` is not under `src/modules/`.

## Tasks & Acceptance

**Execution:**
- [x] `tests/unit/docs-parity.test.ts` + `src/docs/route-parity.ts` -- failing tests first, then pure `compareRoutes({express, openapi, serverPrefix})` returning `{undocumented, unrouted}`; `listExpressRoutes(app)` walks `listRoutes()` into `{method, path}` -- INV-11, E01-REQ-12, parity reverse/exceptions
- [x] `tests/unit/docs-examples.test.ts` + `src/docs/examples-check.ts` -- pure `findMissingExamples(document)` resolving `$ref`; 204 needs no example -- examples clauses
- [x] `tests/api/docs.test.ts` + `src/docs/openapi-document.ts`, `src/docs/swagger-theme.ts`, `src/docs/docs.routes.ts` -- build document per request, theme string, UI and JSON routes, redirect, CSP, offline check, fresh document, tag order, info, no token -- E01-REQ-11
- [x] `tests/api/docs-parity.test.ts`, `tests/api/docs-examples.test.ts` -- real-app parity and examples over `/api-docs.json` (also after registering an extra `defineRoute` route to prove both directions on the live app)
- [x] `README.md`, `tests/unit/readme-map.test.ts` -- 12/8 split, Swagger UI as Half A and working, A-10 cites parity and docs tests, demo script, structure
- [x] `_bmad-output/.../pair-contract-...md`, sprint plan -- contract 3.4 was already written by the planning commit (5aba6a8) and needed no change here; the sprint plan's "Not in this sprint" line was stale and is fixed

**Acceptance Criteria:**
- E01-REQ-11: WHEN a client requests `/api-docs/` or `/api-docs.json`, the API shall return 200 without a token.
- E01-REQ-12: IF a route of the built app has no OpenAPI operation, THEN the parity API test shall fail.
- INV-11: The API shall keep the document and the Express routes identical in both directions.
- INV-12: The docs tests shall need no network.

## Implementation Notes

- Done inline, no subagents (non-interactive run). Tests first: parity, examples, docs API and README-map tests were red before `src/docs/` and the README changed.
- Files: `src/docs/{document-shape,route-parity,examples-check,openapi-document,swagger-theme,docs.routes}.ts`; tests `tests/unit/docs-{parity,examples,layering}.test.ts`, `tests/api/docs{,-fresh,-parity,-parity-drift,-examples}.test.ts`; README, `tests/unit/readme-map.test.ts`, sprint plan.
- Express walk: the installed router 2.3.0 has `Router#listRoutes()` (mount path, methods, nested router), used instead of reading `stack` and layer regexps; a clear error says what to update if a future router lacks it.
- Decisions: the page loads the spec by URL (`swaggerUrl`), so it is always fresh; the document is rebuilt per request (about 8 ms). `/api-docs` redirects (302) to `/api-docs/` because the page uses relative asset URLs. The docs router overrides helmet's CSP for `/api-docs*` only: no `upgrade-insecure-requests` (breaks plain-http localhost in some browsers), no external style or font sources. Swagger UI 5.36 switches itself to dark mode on `prefers-color-scheme: dark`, so paper and text colors apply to `html:not(.dark-mode)` only. Tag descriptions come from the mockup.
- Changed one earlier test on purpose: `tests/api/app.test.ts` said `docsRouter` is empty; docs are Half A's now, so it asserts the router is non-empty (the movies and admin routers stay asserted empty).
- Checked for real: built server on a temporary mongod; `/api-docs`, `/api-docs/`, `/api-docs.json` fetched, headless Chrome rendered the page (tags in order, themed top bar, red Authorize), register, login and `GET /users/me` gave 200. Server and mongod stopped. Not done: clicking Try it out in a real browser session.
- Known, left alone: swagger-ui-express serves all of swagger-ui-dist, so `/api-docs/index.html` (stock page that points at the Swagger petstore) is reachable. The themed page never loads it. (Fixed in improvement round 1: both stock files answer 404.)

## Plan Change Log

## Review Triage Log

Quick review, inline (no subagents), pass 1 over the diff since baseline.

| Verdict | Route | Finding and evidence |
|---|---|---|
| low | reject | `/api-docs/index.html` and `swagger-initializer.js` from swagger-ui-dist are reachable and point at an external petstore. Real, but the themed page never loads them and blocking them needs extra routes. |
| false | reject | "`/API-DOCS` (other case) breaks the redirect or assets." Express routing is case-insensitive for the redirect, the mount and the page route; assets resolve against the requested casing. |
| false | reject | "Parity could pass with Express routes missing, if `listRoutes` returned nothing." The API test asserts more than 10 routes and specific entries (`GET /api/v1/auth/login`, `/health` twice, docs routes). |
| false | reject | "A route outside `/api/v1` with a documented path passes." `docs-parity.test.ts` unit test shows `POST /auth/login` at the root is reported. |

## Design Notes

- Parity keys: Express `:id` becomes `{id}`; the `/api/v1` prefix is stripped; `HEAD` is skipped. A route outside the prefix is accepted only as `GET /health` with its twin under the prefix (the `/health` double mount) or it is a docs path (`/api-docs`, `/api-docs.json`, `/api-docs/...`). Operations are compared as `METHOD /path`.
- Theme: one `customCss` string built from the DESIGN.md tokens (ink top bar with "Movie Reviews API" text, 4px marquee-gold bar, paper background, Georgia title, reel-red Authorize button and links); logo and URL box hidden; method colors untouched.
- Spec delivery: `swaggerUrl: '/api-docs.json'` (not inline) so the UI always shows the current document.

## Verification

**Commands:**
- `npx vitest run tests/unit/docs-parity.test.ts tests/unit/docs-examples.test.ts tests/api/docs.test.ts tests/api/docs-parity.test.ts tests/api/docs-examples.test.ts tests/unit/readme-map.test.ts` -- expected: pass
- `npm run lint && npm run typecheck && npm test && npm run test:coverage && npx prettier --check .` -- expected: exit 0

**Manual checks (if no CLI):**
- Run the built server on a temporary mongod; fetch `/api-docs/` and `/api-docs.json`; stop it.

## Improvement round 1

After code review. Docs and code, each code fix with a test written first.

| # | Kind | Finding | Fix | Test |
|---|---|---|---|---|
| 1 | blocking | Arch spine AD-15 gave Swagger serving to Half B; the contract index said the document is built in `src/common/openapi/`. | AD-15 now gives Swagger UI serving and `src/docs/` to Half A (pair contract 3.4). The index says built in `src/docs/` from the registry in `src/common/openapi/`; ErrorResponse and page envelope paths point at `src/contracts/schemas.ts`, where the code has them. | n/a (docs) |
| 2 | blocking | Initiative backlog still listed Swagger UI under Half B's touch point. | Dropped from the touch point; agrees with CAP-7. | n/a (docs) |
| 3 | blocking | The health double-mount deferral was still open; this plan said contract 3.4 was fixed by this story. | Deferral marked resolved with its evidence. Plan line now says 3.4 came from the planning commit and this story fixed only the sprint plan. A grep of `_bmad-output/` found no other live claim that Half B or the partner owns Swagger UI, `/api-docs` or `src/docs/` (older story plans and Decision lines describe the past and were left). | n/a (docs) |
| 4 | non-blocking | The root-twin exception accepted any root route that had an `/api/v1` twin. | Only `GET /health` is accepted as a root twin, and only with its twin. | `tests/unit/docs-parity.test.ts`: root `POST /auth/login`, `GET /users/me` and `POST /health` with twins are reported |
| 5 | non-blocking | `listExpressRoutes` was never tested on a nested router; its blind spots were not written down. | Unit test on synthetic routers, including a sub-router mounted at `/:movieId/reviews` and `/movies/:movieId`. The doc comment names the blind spots: `use()` handlers, mounted sub-apps, explicit `app.head`. | `tests/unit/docs-parity.test.ts` |
| 6 | non-blocking | The UI would call the online validator badge. | `validatorUrl: null` in `swaggerOptions`. | `tests/api/docs.test.ts`: init script has `"validatorUrl": null` |
| 7 | non-blocking | The redirect Location was built from the request's own URL, so an absolute-form target chose the redirect host. | Location is `/api-docs/` plus the original query string. | `tests/api/docs.test.ts`: raw `http.request` with target `http://evil.example/api-docs?x=1&y=2` gives `/api-docs/?x=1&y=2` |
| 8 | non-blocking | Stock `/api-docs/index.html` and `swagger-initializer.js` (petstore) were reachable. | `hideStockFiles` before the static handler gives a `NotFoundError` (ErrorResponse 404). The path is decoded and normalized, so `%69ndex.html`, `./`, `//` and upper case are covered. | `tests/api/docs.test.ts`: seven variants give 404 `NOT_FOUND`; the themed page and its assets still give 200 |
| 9 | non-blocking | Theme recolored `.opblock-tag`, which DESIGN.md does not allow. | Rule removed. | `tests/api/docs.test.ts`: CSS has no `opblock-tag` |

Checks after the round: lint, typecheck, test (529), test:coverage and `prettier --check .` all exit 0.


Superseded in part by story 1.7: `persistAuthorization` is now false (a reload clears the token). The `true` above is the 1.4 record.

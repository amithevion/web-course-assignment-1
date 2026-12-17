---
title: "Movie Reviews REST API — Product Brief"
template: brief
label: "Product Brief"
version: 1.4.0
status: final
created: 2026-12-17
updated: 2026-12-17
stakes: internal (graded university assignment, submitted as a public GitHub repo)
sources:
  - "uploads: מטלה 1.docx (assignment brief, Hebrew)"
  - ../brainstorm-movie-reviews-api/brainstorm-movie-reviews-api.md
---

# Movie Reviews REST API — Product Brief

## Executive summary

Movie Reviews is a REST API for a shared movie catalog where registered people post a star rating and a written review for each movie. Anyone can browse, search and filter the catalog, and every movie shows how many reviews it has and its average rating. Registered users add movies and write one review per movie. Admins moderate everything.

The product exists to satisfy a university assignment, and it is judged by a grader who clones the repository, runs the tests, and explores the API in Swagger. The brief leaves many rules open on purpose, so the real quality bar is judgment: every open gap gets an explicit, tested, documented decision.

v1 delivers the full catalog, reviews, ratings and user/permission system on Node.js, Express, TypeScript and MongoDB, with Swagger docs generated from the same schemas that validate requests, and three layers of tests (unit, integration, API) written test-first and runnable with one command and no external database.

## Problem

The assignment asks for a movie and review API but leaves the behavior underspecified: who may do what, how ratings aggregate, what happens on delete, how search works. A submission that only "has the endpoints" can still be inconsistent, insecure (anyone deletes anything) or hard to verify. The grader has limited time, so anything that is hard to run or hard to check costs marks.

## Solution

A backend-only REST API, versioned under `/api/v1`, with four areas:

- **Movies:** add, edit, delete, view details, and list with text search, filters (genre, year range, director, actor, minimum rating), sorting and pagination.
- **Reviews:** a 1 to 5 star rating plus free text, written by a logged-in user, at most one per user per movie, editable and deletable by its author or an admin.
- **Ratings:** every movie carries its review count and average rating, kept up to date whenever a review changes, so details, lists and "top rated" sorting are instant.
- **Users and permissions:** register, log in to get a JWT, see your own profile; two roles (`user`, `admin`); public reads, authenticated writes, owner-or-admin edits.

The "interface" is Swagger UI at `/api-docs`: every endpoint documented with examples, and an Authorize button so protected calls can be tried in the browser.

## What makes it different

The alternative is a minimal submission that implements the bullet list literally. This one differs in craft and verifiability:

- Every open question in the brief has a written, tested answer (README "Design decisions").
- Docs cannot drift from code, because Swagger is generated from the validation schemas.
- Rating aggregates are stored and maintained, not recomputed from every review.
- `npm ci && npm test` passes on a clean machine with an in-memory MongoDB, and CI runs it on every pull request.
- The README maps each assignment requirement to its endpoint and its tests.

## Who it serves

- **The grader (primary):** a lecturer or TA with a checklist and limited time. Great looks like: clone, one command, green tests, a seeded admin, and every requirement findable in minutes.
- **The student pair (builders):** need a clean commit history, small reviewable changes and a demo script for the required video.
- **Movie fans (in-story users):** browse without an account, find well-rated movies by genre, read reviews, and post their own opinion once per movie.
- **Admins (in-story users):** keep the catalog and reviews clean, and promote trusted users.

## Success criteria

- All assignment requirements are met and each is traceable in the README to an endpoint and at least one test.
- `npm ci && npm test` passes on a clean machine with no MongoDB installed; CI is green on the main branch.
- Unit, integration and API test suites all exist; line coverage of `src/` is at least 80%.
- Every endpoint appears in Swagger UI with request and response examples; protected endpoints work via the Authorize button.
- Unauthorized and forbidden actions return 401 and 403 with the standard error shape; invalid input returns 400 with field-level details.
- The git history shows frequent, small commits, with tests landing before or with their implementation.

## Scope

**In v1:** movies CRUD, search, filter, sort, pagination; reviews CRUD with one review per user per movie; stored review count and average rating on movies; register, login, profile; roles and ownership rules; admin user management (list, change role, delete); central error handling; request validation; Swagger; unit, integration and API tests; seed script; health endpoint; README with decisions and requirement map; CI; lint and format.

**Not in v1:** any frontend app, refresh tokens or logout lists, soft delete, separate people (actor/director) entities, importing data from external movie databases, recommendations, review likes, watchlists.

## Vision

If the API outlives the assignment, the stored rating aggregates and clean module boundaries make it easy to add a small web client, review "helpful" votes, a rating histogram per movie, and people pages for directors and actors.

## Assumptions

- Rating scale is integer 1 to 5. The brief only says "numeric rating". [ASSUMPTION]
- Any registered user may add a movie; the brief does not say. Edits and deletes are limited to the creator or an admin. [ASSUMPTION]
- Deleting a movie deletes its reviews; deleting a user deletes their reviews and updates the affected movie ratings. [ASSUMPTION]
- The deliverable is the API only. The assignment names no frontend. [ASSUMPTION]

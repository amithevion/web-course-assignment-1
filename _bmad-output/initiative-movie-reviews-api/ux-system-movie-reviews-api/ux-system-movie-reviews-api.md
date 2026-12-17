---
title: "Movie Reviews REST API — System UX Design"
template: ux-system
label: "System UX Design"
version: 1.0.0
status: final
created: 2026-12-17
updated: 2026-12-17
companions: [DESIGN.md, EXPERIENCE.md]
sources:
  - ../prd-movie-reviews-api/prd-movie-reviews-api.md
  - ../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
---

# Movie Reviews REST API — System UX Design

## Table of Contents

- [Design brief and foundation](#design-brief-and-foundation)
- [Visual identity and tokens](#visual-identity-and-tokens)
- [Information architecture](#information-architecture)
- [Component and state patterns](#component-and-state-patterns)
- [Interaction and accessibility](#interaction-and-accessibility)
- [Key system flows](#key-system-flows)
- [Artifacts and handoffs](#artifacts-and-handoffs)
- [Open questions](#open-questions)

## Design brief and foundation

Form factor: a backend REST API with no app screens. The user-facing surfaces are HTTP responses and Swagger UI at `/api-docs`, so this UX system designs the developer and grader experience. Posture: inherit Swagger UI as the UI system and add only a thin visual layer. Contracts: [DESIGN.md](DESIGN.md) (visual tokens) and [EXPERIENCE.md](EXPERIENCE.md) (behavior, shapes, states, flows). Inputs: the [PRD](../prd-movie-reviews-api/prd-movie-reviews-api.md) journeys and invariants, and the [architecture spine](../arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md) conventions.

## Visual identity and tokens

Stock Swagger UI with a cinema accent: dark ink top bar with a gold bar, serif title, deep red Authorize button, warm paper background. All text pairs are at or above 7:1 contrast. Method colors stay Swagger defaults. See [DESIGN.md](DESIGN.md).

## Information architecture

Five Swagger tags in journey order: System, Auth, Movies, Reviews, Users. Reviews nest under movies for create and list. See [EXPERIENCE.md#information-architecture](EXPERIENCE.md#information-architecture).

## Component and state patterns

Seven resource representations (UserDto, PublicUser, MovieDto with `rating: { average, count }`, ReviewDto, AuthResult and TokenPair, Page, ErrorResponse) and a full status-code table with message patterns and check order. See [EXPERIENCE.md#component-patterns](EXPERIENCE.md#component-patterns) and [EXPERIENCE.md#state-patterns](EXPERIENCE.md#state-patterns).

## Interaction and accessibility

Authorize once per open page (the token is held in memory only, so a reload means Authorize again); every operation has a working example; documented query parameters for discovery; `PUT` for updates, with any subset of fields. Voice: short, specific, never internal. No formal accessibility standard requested. See [EXPERIENCE.md#voice-and-tone](EXPERIENCE.md#voice-and-tone) and [EXPERIENCE.md#interaction-primitives](EXPERIENCE.md#interaction-primitives).

## Key system flows

Grader verifies the submission (UJ-1), fan reviews a movie (UJ-3), admin moderates (UJ-5), each with failure paths. See [EXPERIENCE.md#key-flows](EXPERIENCE.md#key-flows).

## Artifacts and handoffs

- Mockup of the customized docs page: [mockups/swagger-docs.html](mockups/swagger-docs.html).
- No external design tools used.

## Open questions

- **Web client (PRD OQ-1):** Amit decides whether a frontend is wanted. If yes, a new `ux-epic` adds screens; these contracts already define the data each screen shows.

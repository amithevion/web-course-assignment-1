---
id: 1
type: story
title: "Admins list, promote and remove users"
parent: epic-administration-and-submission
covers: [E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-14]
okrs: [OKR-5, OKR-6]
invariants: [INV-3, INV-5, INV-6, INV-8, INV-11]
context:
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md
  - _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md
  - _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html
after: ["3.2"]
refined: true
hitl: false
risk: medium
---

# Admins list, promote and remove users

## Description

An admin lists users, changes a user's role and deletes a user, whose reviews disappear while every affected movie rating stays correct; admins cannot demote or delete themselves.

## Requirements

- **E04-REQ-01 — List users:** WHEN an admin requests `GET /users`, the API shall return a Page of UserDto.
- **E04-REQ-02 — Change role:** WHEN an admin sets a user's role to `user` or `admin`, the API shall save the role and return 200 with the UserDto.
- **E04-REQ-03 — Delete user:** WHEN an admin deletes a user, the API shall remove the user's reviews and then the user, and return 204.
- **E04-REQ-04 (OKR-6) — Ratings after user delete:** WHEN a deleted user's reviews are removed, the users service shall update the rating summary of each affected movie.
- **E04-REQ-05 — Self protection:** IF an admin changes their own role or deletes their own account, THEN the API shall return 403.
- **E04-REQ-06 — Missing user:** IF the target user does not exist, THEN the API shall return 404.
- **E04-REQ-14 (OKR-5) — Edge-path tests:** Each admin route shall have API tests for 401, 403 and 400.
- **Demoted access:** WHEN an admin demotes another admin, the API shall refuse that user's next admin-only request with 403.

## Invariants & Boundaries

- Binding invariants: `INV-3` (Owner or admin), `INV-5` (Rating consistency), `INV-6` (Error shape), `INV-8` (No hash exposure), `INV-11` (Docs parity)
- Must not change: behavior delivered by earlier stories; their tests stay green.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 | GET /users as admin / member / no token | 200 Page / 403 / 401 | API test |
| E04-REQ-02 | PATCH role to admin; role "owner" | 200; 400 | API test |
| E04-REQ-03, 04 | DELETE user with reviews on 2 movies | 204; reviews gone; both summaries equal recalculation | API + integration test |
| E04-REQ-05 | Admin deletes or demotes self | 403 | API test |
| E04-REQ-06 | DELETE /users/{unknown} | 404 | API test |

Verify: As the admin, promote a member to admin (200), delete another member who reviewed two movies (204), and both movies show updated counts and averages; deleting yourself gets 403.

## References

- parent — _bmad-output/initiative-movie-reviews-api/tickets/epic-administration-and-submission/epic-administration-and-submission.md, section Requirements
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#information-architecture
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#state-patterns
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/EXPERIENCE.md#key-flows
- architecture — _bmad-output/initiative-movie-reviews-api/arch-spine-movie-reviews-api/arch-spine-movie-reviews-api.md (AD-4, AD-5, AD-7, AD-8)
- design — _bmad-output/initiative-movie-reviews-api/ux-system-movie-reviews-api/mockups/swagger-docs.html

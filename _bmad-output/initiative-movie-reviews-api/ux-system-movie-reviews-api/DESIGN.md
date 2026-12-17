---
name: Movie Reviews API Docs
description: Visual layer for the Swagger UI at /api-docs, the only screen this product has.
status: final
updated: 2026-12-17
colors:
  ink: '#1C1917'
  ink-muted: '#57534E'
  paper: '#FAF7F2'
  surface: '#FFFFFF'
  reel-red: '#9F1D20'
  marquee-gold: '#E8B54A'
  text-primary: '{colors.ink}'
  text-secondary: '{colors.ink-muted}'
  background: '{colors.paper}'
  accent: '{colors.reel-red}'
  on-accent: '{colors.surface}'
  highlight: '{colors.marquee-gold}'
typography:
  body:
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    fontSize: 14px
    lineHeight: 1.5
  title:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: 32px
    fontWeight: 700
  code:
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    fontSize: 13px
rounded:
  sm: 4px
  md: 6px
spacing:
  '1': 4px
  '2': 8px
  '4': 16px
  '6': 24px
components:
  topbar:
    background: '{colors.ink}'
    text: '{colors.surface}'
    accent-bar: '{colors.highlight}'
  info-title:
    font: '{typography.title}'
    text: '{colors.text-primary}'
  button-authorize:
    background: '{colors.accent}'
    text: '{colors.on-accent}'
    radius: '{rounded.sm}'
  page:
    background: '{colors.background}'
---

# Movie Reviews API Docs — DESIGN.md

## Brand & Style

The product has no app screens. Its only visual surface is Swagger UI at `/api-docs`. The posture is "stock Swagger UI with a light cinema accent": keep every Swagger default for method colors, layout and controls, and change only the top bar, the title and the Authorize button. A grader must recognize standard Swagger at a glance.

## Colors

- `{colors.ink}` — top bar background and main text. Contrast on white 17.5:1.
- `{colors.ink-muted}` — secondary text in the description block. Contrast on `{colors.paper}` 7.1:1.
- `{colors.paper}` — page background behind the operation list.
- `{colors.reel-red}` — Authorize button and links in the description. White text on it is 7.9:1.
- `{colors.marquee-gold}` — a 4px bar under the top bar only. Never used for text on light backgrounds.
- HTTP method colors (GET blue, POST green, PUT orange, DELETE red) stay Swagger defaults. Do not restyle them.

## Typography

`{typography.title}` for the API title only. Everything else keeps Swagger's sans-serif body and monospace code fonts.

## Components

- **Top bar:** `{components.topbar.background}` with the text "Movie Reviews API" and a gold accent bar. The Swagger logo and URL box are hidden.
- **Info block:** title, version `v1`, a three-line description: base URL, how to get a token, link to the README.
- **Authorize button:** `{components.button-authorize.background}` with white text.

## Do's and Don'ts

| Do | Don't |
|---|---|
| Ship the theme as one `customCss` string in `swagger-ui-express` options | Load external fonts, images or scripts (tests and graders may be offline) |
| Keep `persistAuthorization: false` so the token lives only in the open page and a reload asks for Authorize again (story 1.7; story 1.4 had `true`) | Restyle method badges or schema views |
| Set `customSiteTitle` to "Movie Reviews API" | Add a custom logo file |

`EXPERIENCE.md` and this file win on conflict with any mockup.

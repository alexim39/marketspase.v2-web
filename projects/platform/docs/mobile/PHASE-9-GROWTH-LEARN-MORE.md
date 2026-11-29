# Phase 9 — Campaigns, Promote, Learn, More and Launch

This phase covers the growth, launch and utility routes that sit outside the
core workspace. Each route selects a dedicated mobile entry below 960px. The
promotion hub now has dedicated native mobile and desktop workspaces.

## Routes migrated

| Area | Routes |
| --- | --- |
| Activation | `dashboard/activate` |
| Launch path | `dashboard/path` |
| Campaigns | `dashboard/campaigns` |
| Promote | `dashboard/promote` — shared facade + overview, share, page and toolkit sections |
| Learn | `dashboard/learn`, `dashboard/learn/video-of-the-week`, `dashboard/learn/video-of-the-week/:id`, `dashboard/learn/video-of-the-week/:id/reflections` |
| More | `dashboard/more` |

The weekly video index is reused for both the current video and the dated
video route; reflections keeps its own mobile entry.

## Mobile behaviour

- Activation keeps account, order, product and sponsor status in stacked
  cards with the back action visible.
- Launch path keeps the progress ring, next milestone and CTA in one column.
- Campaign funding cards keep fairness and allocation notes readable without
  a horizontal table.
- Promote becomes a native lead-promotion workspace: a page-readiness hero,
  live page preview, lead pulse, quick-share pad, share hub with personal and
  referral links, social channels, message templates, readiness checklist,
  social profile list and a pipeline/toolkit section. Desktop mirrors the same
  four sections with a wide preview, side inspector cards, channel grid and
  feature cards. Real profile photos use `async-avatar`.
- Learn keeps the video-of-the-week card, rank comparison and course progress
  in a compact card grid.
- Video briefing and reflections keep the media, notes and completion actions
  stacked.
- More keeps the profile card, install prompt and utility links in a single
  column.
- Each mobile shell clips horizontal overflow.

## Verification

- `npm run build:platform` passes.
- Checked the activation, launch path, campaigns, promote, Learn, video and
  More routes at `390×844`; promoted checks at desktop `1000` and `1400`.
- No document-level horizontal scroll on Promote at 390px.
- Promote route titles, guards, lazy loading and API calls are unchanged.

Admin remains out of scope.

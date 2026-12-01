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
| Prospecting guides | `dashboard/resources/prospecting-contents` — local-progress facade + overview, guides, talk track and practice sections |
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
- Prospecting guides becomes a native guide workspace: conversation-readiness
  hero, next best step, guide library with open/download and local read
  tracking, five-move talk track, common prospect moments, tone rules and a
  persisted five-step practice checklist. Desktop mirrors the same sections
  with a readable guide library, readiness inspector and pipeline hand-off.
- Learn keeps the video-of-the-week card, rank comparison and course progress
  in a compact card grid.
- Video of the week is a native watch experience: an edge-to-edge player with
  verified progress, week status, commitment checklist, reflection composer,
  team reflections and a swipeable past-week archive. Desktop mirrors it with
  a cinematic player hero, watch progress, commitment/streak sidebar, archive
  and full reflection workspace.
- More is a native one-stop centre: an account hero with profile completeness,
  quick actions, live destination search, grouped account/insight/support
  lists, install prompt and help entry. Desktop mirrors it with a wide account
  hero, quick-action row, searchable destination grid and profile/install/help
  sidebar. The standalone admin console is intentionally not linked from this
  user-facing hub on either layout.
- Each mobile shell clips horizontal overflow.

## Verification

- `npm run build:platform` passes.
- Checked the activation, launch path, campaigns, promote, prospecting guides,
  Learn, video and More routes at `390×844`; promoted checks at desktop `1000`
  and `1400`.
- No document-level horizontal scroll on Promote at 390px.
- More checked at `390×844` and `1400×900` with an admin account; no Admin
  console link or empty admin card renders.
- Promote route titles, guards, lazy loading and API calls are unchanged.

Admin remains out of scope.

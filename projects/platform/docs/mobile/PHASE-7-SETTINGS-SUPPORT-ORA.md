# Phase 7 — Settings, Support, Resources and Ora

This phase puts the remaining account and help surfaces behind device-aware
routing. Every route keeps its existing desktop view and gets a dedicated
mobile entry below 960px.

## Routes migrated

| Area | Routes |
| --- | --- |
| Settings | `dashboard/settings/profiles`, `appearance`, `verification`, `landing-page`, `billing`, `trust` |
| Support | `dashboard/support/ticket`, `dashboard/support/about/app` |
| Resources | `dashboard/resources/ads-contents`, `dashboard/resources/prospecting-contents` |
| Ora | `dashboard/ora` |

## Mobile behaviour

- Account profile, verification and trust screens keep their status cards and
  call-to-action groups in a single readable column.
- Appearance choices remain large tap targets with the selected state visible.
- Landing-page editing keeps the form and live preview stacked.
- Billing reuses the wallet patterns already migrated in Phase 3.
- Support ticket fields and priority controls stack full-width with 44px
  controls.
- Content library and prospecting guides keep their copy/share/download
  actions in mobile cards.
- Ora keeps the chat composer and suggested prompts usable at 390px.
- Each page host clips horizontal overflow so wide forms or preview strips
  cannot widen the document.

## Profile workspace

- Mobile is a native two-level setup: identity hero with the real photo and
  presence pulse, completion checklist, section rows, public lead page and
  security links. Each editor saves in place and returns to the overview.
- Desktop is a single settings workspace: breadcrumb, identity hero,
  completion meter, sticky section navigation, focused editor pane and a
  photo / facts / public-page rail. The old duplicate page header is gone.
- Photo and profile updates flow through `PartnerService` into the shared
  auth session, so the shell topbar, sidenav and `/dashboard/more` all show
  the same latest photo and online state.
- Required-field validation blocks save requests on both layouts; mentor
  consent, public-link copy, photo upload and delete confirmation are kept.

## Verification

- `npm run build:platform` passes (development and production).
- Checked all eleven routes at `390×844`; settings profile also checked at
  `1000×900` and `1400×900`.
- No document-level horizontal scroll.
- Route titles, guards and API payloads are unchanged.

Admin remains out of scope.

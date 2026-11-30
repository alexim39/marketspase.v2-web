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

- Account profile and verification screens keep their status cards and
  call-to-action groups in a single readable column.
- Trust &amp; compliance is a native compliance centre: score hero, checklist,
  records, consent, disclosure, data rights, legal/support and closure.
- Appearance is a native theme picker: live phone preview, large theme rows,
  effective-mode summary and a per-device persistence note.
- Landing-page editing keeps the form and live preview stacked.
- Billing reuses the wallet patterns already migrated in Phase 3.
- Support is a native help centre: help hero, popular topics, ticket form with
  priority cards, a post-submit confirmation state, process steps, tips and
  direct contact actions.
- SMS is a native centre: credit hero, four-tab bar, a three-step compose
  flow, delivery history, templates and opt-outs with bottom-sheet details.
- Home is a native command centre: greeting hero with live business stats,
  next-action card, quick actions, growth engine, business glance grid,
  starter checklist, today's plan, community and activity.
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

## Trust & compliance workspace

- Desktop is a compliance workspace: identity hero with score ring, account
  facts, four-point checklist, records, data rights, consent, earnings
  disclosure, legal links and a sticky protection/support rail.
- Mobile is a native compliance centre: app bar, score hero, checklist rows,
  records, account snapshot, consent, collapsible disclosure, data rights,
  legal/support and account closure.
- Both layouts share one facade for the existing reads, records count and
  data export, so API behaviour and export payloads stay unchanged.

## Help centre workspace

- Mobile uses a native help centre: app bar, support hero, popular topics,
  ticket form with labelled field cards and priority cards, success summary,
  response steps, pre-submit checks and direct contact options.
- Desktop uses a help-centre workspace: support hero with response-time card,
  full ticket form, post-submit confirmation, process steps and a sticky
  self-service/tips/contact rail.
- Ticket submission now sends the plain form payload, preserves all legacy
  categories and priorities, and shows a reference on success.
- The ticket date field has an explicit calendar action that opens the native
  date picker on mobile and desktop, with a focus/click fallback.

## Home dashboard workspace

- Mobile uses a native command centre: gradient greeting hero, wallet /
  follow-up / team stats, next-action card, quick-action grid, growth engine,
  business glance cards, starter checklist, priority plan and community feed.
- Desktop uses a complete dashboard: command hero with next action, six KPI
  cards, quick-action bar, growth engine, weekly briefing, priority plan,
  business modules, community and an activity rail.
- Both layouts read the same `HomeFacade`; existing API fan-out, bonus claim,
  dismissals and navigation are unchanged.

## SMS workspace

- Mobile uses a native SMS centre: app bar, SMS-credit wallet, four-section
  tab bar, three-step recipient → message → review flow, history cards with
  a bottom-sheet campaign detail, templates and opt-outs.
- Desktop uses a full SMS workspace: credit hero, recipient picker, Ora
  composer, live price review, history with a campaign-detail rail, template
  grid and opt-out controls.
- The wallet withdrawal dialog now uses the same labelled field-card form
  language as the store editor, including bank, account, amount and password
  fields plus a custom save-account switch.

## Appearance workspace

- Mobile uses a native theme-setting flow: app bar, live phone preview,
  Light / Dark / System rows with thumbnails, selected state, system-follow
  note and per-device persistence.
- Desktop uses an appearance hero with a live device preview, three visual
  theme cards, a current-appearance summary and a guidance rail.
- Both layouts use the shared `ThemeService`; changes apply instantly and
  persist on the current device.

## Verification

- `npm run build:platform` passes (development and production).
- Checked settings profile, appearance, trust &amp; compliance, SMS, the help
  centre and Home at `390×844`, `1000×900` and `1400×900`.
- Checked ticket validation, full submission and the success summary.
- Checked the explicit ticket date-picker action on mobile.
- Checked the billing withdrawal dialog at desktop width, including bank
  search, account resolution, amount entry and the password review step.
- No document-level horizontal scroll.
- Route titles, guards and API payloads are unchanged.

Admin remains out of scope.

# Phase 4 — Pipeline, Team and Network

Phase 4 brings the daily relationship workspace onto mobile: prospects, the
pipeline board, mentoring queues, partner dossiers, teams and the network.
Desktop templates stay in `desktop/`; every route selects a dedicated mobile
view below 960px.

## Routes migrated

| Area | Routes | Pattern |
| --- | --- | --- |
| Prospects | `dashboard/prospects/pipeline`, `customer-leads`, `reminders`, `board`, `new`, `detail/:id`, `edit/:id` | Shared facade + desktop/mobile views |
| Team hub | `dashboard/team` | Shared facade + native mobile and desktop workspaces (overview, priority, health, grow) |
| Mentor onboarding | `dashboard/team/handoffs` | Shared facade + mobile card queue |
| Activation | `dashboard/mentorship/team/activation` | Shared facade + native mobile and desktop activation workspaces (overview, members, playbook, tools) |
| Partners | `dashboard/mentorship/partners/my-partners` | Shared facade + mobile partner cards |
| Partner dossier | `.../my-partners/detail/:id` | Dedicated native mobile dossier |
| Partner prospects | `.../my-partners/contacts/:id` | Native mobile and desktop workspaces: hero, section tabs, queue, pipeline and bulk coaching |
| Prospect detail | `.../my-partners/contact-detail/:id` | Dedicated mobile shell over the responsive detail |
| Teams | `dashboard/mentorship/team/members`, `new`, `member/:id`, `detail/:id` | Dedicated mobile shells over the responsive team views |
| Network | `dashboard/network/tree` | Mobile drill-down list with the same network reads |
| Org chart | `dashboard/network/org` | Dedicated mobile view of the generation chart |
| Member 360 | `dashboard/network/view/:id` | Dedicated mobile read-only member view |

`dashboard/team/handoffs` is also reachable from the sidebar as a top-level
team task route, so the route keeps its title, guard and data behaviour.

## Shared state

- Prospect, customer-lead, reminder, board, quick-add and prospect-detail
  facades are provided by their route wrapper. Data loads once with
  `ensureLoaded()` and survives a desktop/mobile view swap.
- Team hub, mentor handoffs and activation board use the same facade pattern.
  The team hub facade adds priority filters/search/sort, training coverage,
  health and URL-backed section state for both views.
- The activation facade owns the four-section workspace, URL-backed
  search/filter/sort/paging, training coverage, priority ordering, real
  `PeopleIdentityService` identities and mentor check-in writes. Both views
  read the same signals, so a desktop/mobile swap keeps the selected section
  and filters.
- My partners owns list/filter/pagination/presence/activation-stamp state in
  one facade; both views read the same signals.
- Partner prospects keeps server truth in the existing container and gives each
  view one shared UI facade for filters, selection and paging. The desktop
  workspace also persists the active section and filters in the URL. The
  container ignores stale page responses when filters change quickly.
- Legacy operational containers (partner dossier, downlines, teams) keep their
  existing services and are mounted through device-aware mobile shells. Their
  templates were already responsive, so the shell avoids rewriting approved
  workflows while still giving each route a dedicated mobile entry point.
- The network tree mobile view uses the same `NetworkService` reads and keeps
  drill-down state locally. Desktop keeps the SVG tidy-tree.

## Mobile UX

- Pipeline hero actions stack, the referral link wraps, and no action bar
  clips at 390px.
- Tables become labeled cards; long names and usernames truncate with full
  values available on the detail page.
- Team hub becomes a native workspace: hero KPIs, sticky section tabs, priority
  member cards with training stamps, a health/momentum view and full-width grow
  tools. Desktop uses the same sections with a complete priority table.
- Team member identity is resolved through `PeopleIdentityService` and rendered
  with the shared `async-avatar`, so real profile photos and online/recent
  presence pulses appear in both the priority cards and desktop table.
- Activation becomes a native command centre: activation coverage hero,
  training bars, priority members, rich member cards with first-7-days tasks,
  mentor-bonus state and inline check-ins, plus dedicated playbook and tools
  sections. Desktop uses a master–detail queue with a focused inspector; below
  1180px the list and inspector switch in place rather than stacking.
- Network tree replaces the wide SVG canvas with a breadcrumb-style drill-down:
  current member, direct partners, search across the loaded tree, and a 360
  link for every row.
- Touch targets are at least 44px on mobile actions, filters and form controls.
- Bottom padding keeps final actions above the fixed dashboard navigation.

## Verification

- `npm run build:platform` passes after each group.
- CDP checks at `390×844` and desktop `1000`/`1400` widths for:
  - pipeline, customer leads, reminders, board, quick-add, prospect detail,
    edit contact;
  - team hub, handoffs, activation board, my partners;
  - network tree, org chart, member 360.
- No horizontal document overflow at 390px on the checked routes.
- Desktop route titles, guards, lazy loading and API calls are unchanged.

Admin remains out of scope for this phase.

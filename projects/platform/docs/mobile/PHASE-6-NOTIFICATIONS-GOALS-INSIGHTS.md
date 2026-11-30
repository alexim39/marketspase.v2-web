# Phase 6 — Notifications, Goals, Insights and Progress

This phase brings the reporting and self-management screens behind the same
device-aware routing used by earlier mobile phases. Desktop views stay in
place; each route gets a dedicated mobile entry below 960px.

## Routes migrated

| Area | Routes |
| --- | --- |
| Notifications | `dashboard/notifications/center`, `dashboard/notifications/preferences` |
| Goals | `dashboard/goals` |
| Insights | `dashboard/insights`, `dashboard/insights/my-business`, `dashboard/insights/downloads` |
| Progress | `dashboard/progress` |

## Mobile behaviour

- Notifications summary becomes a compact 2×2 grid instead of a stacked list.
- Notification bulk actions wrap into a 2×2 touch grid with 44px targets.
- Insights highlights use the same 2×2 summary grid and retain the action
  center, funnel and team-health panels below.
- Notification preferences keep their per-category channel controls in
  full-width cards.
- Goals becomes a native personal goal-setting workspace: a goal cockpit with
  portfolio progress and next deadline, status filters, forecast-aware goal
  cards, quick templates and a bottom-sheet goal composer. Desktop mirrors it
  with a cinematic goal hero, portfolio pulse, inline goal studio, filterable
  cards, focus/momentum/playbook sidebar and live sales trend.
- My Business, Reports and Progress reuse their responsive content inside
  dedicated mobile entry points.
- Each mobile shell clips horizontal overflow so charts and wide rows cannot
  widen the document.

## Notification menu

- The mobile bell opens a native full-width inbox sheet below the app bar with
  a soft scrim: live status, unread count, categorised rows, unread dots,
  priority cues, refresh, mark-all-read and empty state.
- The desktop bell opens a 404px anchored inbox panel with the same live data,
  a scrollable latest list, relative times and direct actions into the
  notification centre and preferences.
- Both layouts read `NotificationStreamService`, refresh when opened and keep
  the panel open for refresh/mark-all-read while row taps route into the app.
- The panel uses the shared light/dark surface tokens and caps its height to
  the viewport, so it stays usable on short screens.

## Verification

- `npm run build:platform` passes.
- Checked at `390×844` for all seven routes and at `1440×900` for Insights.
- Checked the notification panel at `390×844` and `1400×900` in light and dark
  themes, including the open, refreshed, marked-read and empty states.
- No document-level horizontal scroll on the checked routes.
- Desktop markup, route titles, guards and API calls are unchanged.

Admin remains out of scope.

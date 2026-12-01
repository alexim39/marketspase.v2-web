# Phase 1 — Wallet and Home pilot

This phase proves the shared-facade wrapper pattern on two real pages before it
is rolled across the rest of the platform.

## Wallet dashboard

```text
dashboard/wallet/dashboard/
  index.component.ts                 # device wrapper + facade provider
  state/wallet-dashboard.facade.ts   # single data/action source
  desktop/wallet-dashboard.component.ts
  mobile/wallet-dashboard.component.{ts,html,scss}
```

- The facade is provided on the wrapper.
- Both views call `ensureLoaded()`, which is idempotent.
- The initial loading guard starts a request exactly once.
- The mobile view turns the wide balance panel into a gradient balance card,
  a vertical metrics list, a 2×2 action grid and tappable transaction cards.
- The desktop template and layout are unchanged.

## Wallet transfers

- Wallet now has a **Send money** action on both layouts.
- Desktop uses a focused transfer workspace with step progress, recipient
  lookup, amount, review and receipt, plus a live transfer summary rail.
- Mobile uses the same flow with full-width touch inputs, a compact step bar,
  safe-area spacing and a floating action dock above the bottom navigation.
- Recipient lookup is exact-match only (`@username`, email or phone), with
  masked contact hints and no directory browsing.
- Sending is cash-only: available cash is `balance - bonusBalance`.
- **Incoming transfers credit the recipient's ordinary `balance`, not
  `bonusBalance`.** Received money is therefore immediately withdrawable and
  usable for activation, purchases and any other normal wallet spend.
- Every transfer writes a sender debit and recipient credit row, is protected
  by password confirmation, idempotency, strict Mongo transactions, daily
  limits and rate limits, and sends in-app/notification-preference delivery.
- Wallet history shows transfer direction and counterparty instead of a
  generic credit/debit title.
- The wallet hero and every transfer recipient surface use the shared
  `async-avatar` with the stored profile photo and live presence pulse. No
  bespoke initials badge is rendered when profile imagery is available.
- Recipient lookup returns the stored photo and last-seen timestamp so the
  transfer page can show the same identity treatment as Messages and Community.

## Home

```text
dashboard/home/
  index.component.ts                 # device wrapper + facade provider
  state/home.facade.ts               # all 13 Home reads and page actions
  desktop/home.component.ts          # original desktop template/styles
  mobile/home.component.{ts,html,scss}
```

- The compact launch-path card now sits **above** the device conditional in
  the wrapper. It stays mounted across a resize, so its five aggregate reads
  are not repeated.
- The mobile view prioritises: activation/profile/bonus, greeting, next best
  action, growth state, weekly briefing, quick actions, at-a-glance cards,
  starter checklist, today’s plan, community and activity.
- Glance and post cards use descendant selectors because their content is
  projected through `async-mobile-card`.

## Duplicate-request protection

Two layers keep network reads stable:

1. Page facades are provided on the wrapper and survive view swaps.
2. `httpCacheInterceptor` shares identical concurrent GETs. Two components
   asking for the same read at the same time receive one network response.
   The in-flight entry is removed on completion or error.

Verified on the authenticated dashboard:

- `390×844` and `1440×900`
- no horizontal overflow
- desktop Home remained mounted while the view switched
- **zero duplicate request URLs**
- **zero additional requests on resize**

## Shared fixes

- The compact launch-path card now uses a two-column grid below 640px; its
  action wraps under the copy instead of squeezing the title.
- The mobile wallet cashflow rows show full amounts; tablet switches to a
  three-column layout.
- The transfer API tests pin the core money rule: the recipient `balance`
  increases, `bonusBalance` is untouched, and paired ledger rows are written.

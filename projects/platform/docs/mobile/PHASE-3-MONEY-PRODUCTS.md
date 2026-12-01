# Phase 3 — money and products

This phase migrates the operational money and product pages behind device
wrappers, with shared facades so data and actions stay identical across views.

## Money

```text
dashboard/wallet/history/
dashboard/wallet/deposit/
dashboard/wallet/deposit/result/
dashboard/compensation/
```

- Wallet history: facade-backed search/type/status/quick filters, grouping,
  paging and load-more, summary balances and CSV export. Mobile uses a native
  ledger hero, day-grouped transaction list, filter drawer and bottom-sheet
  transaction details. Desktop adds a wide ledger hero, transaction table,
  inline/overlay inspector, page-size controls and ledger/support guidance.
- Deposit: shared methods, amount presets/custom input, validation and
  checkout handoff. Mobile uses a native top-up hero with current/new wallet
  balance, method cards, review summary and a fixed continue dock above the
  global bottom nav. Desktop uses a two-column checkout with a sticky summary,
  provider method grid, balance panel and deposit guidance.
- Deposit result: shared polling state; mobile status page for checking,
  success, failure and missing-reference cases.
- Compensation: shared earnings workspace with Overview, Ledger, Plan and
  Bonuses sections. The mobile view uses a native readiness hero, income
  streams, earnings map, searchable/filterable paginated ledger, plan
  simulator/rank ladder and mentor-bonus list. Desktop mirrors the same
  sections with a wide earnings hero, responsive ledger, plan inspector and
  statement export.

## Activation

```text
dashboard/activation/
```

- One shared checkout state now drives both layouts through a three-step flow:
  plan, delivery/mentor and review/pay. Plan changes rotate the idempotency
  key, and the review agreement is required before the wallet debit.
- Delivery and upgrade fields use the store editor field system (bordered
  field groups, uppercase labels, leading icons, inline errors) rather than
  Material form fields, so activation matches the rest of the platform.
- The Essential gallery now has four unique images; the duplicate fifth image
  and its public asset were removed.
- Desktop uses a two-column checkout: the wizard, product gallery, delivery
  form and review checklist on the left, with a sticky order/payment rail and
  a support entry point on the right.
- Mobile uses a native app bar, compact stepper and a fixed action dock above
  the global bottom nav. The full form and review scroll behind the dock, with
  enough safe-area padding to reach the last field and the agreement.
- Activation success and the Signature upgrade share the same design language:
  a status hero, order facts, queue/sponsor guidance, partner toolkit and an
  inline upgrade form that stays reachable after activation.
- API fix: `Transaction.direction` no longer defaults to `null`; the enum
  rejected ordinary activation debit rows. The model now leaves the field
  unset for non-transfer rows and a regression test covers it.

## Products

```text
dashboard/partner/products/catalog/
dashboard/partner/products/product-page/
dashboard/partner/products/resale/
dashboard/partner/products/my-store/
dashboard/partner/products/store-orders/
dashboard/partner/products/purchases/
dashboard/partner/products/checkout/
dashboard/partner/products/guides/
```

- Catalog: shared product filters, cart and load-more; mobile 2-column grid
  with category chips and cart CTA.
- Product page: shared gallery, stock, quantity and cart actions; mobile
  product detail with a sticky purchase flow in the body.
- Resale, My store, Store orders, My orders and Checkout use their existing
  responsive operational templates with a shared facade for logic and state.
- Product guides now has dedicated desktop/mobile components.

## Shared UI fix

`async-mobile-sticky-action` gained an `aboveBottomNav` mode. The catalog cart
bar and deposit continue bar now sit above the fixed dashboard bottom nav
instead of behind it.

## Verification

Checked at `390×844`, `1000` and `1440` desktop widths:

- all money pages render and load their data
- all product/store/checkout pages render without horizontal overflow
- catalog add-to-cart flows into a populated checkout
- checkout prefills the profile delivery address and shows the wallet shortfall
- no old component entry points remain in the routes
- full CI green

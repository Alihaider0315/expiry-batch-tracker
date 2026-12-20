# Changelog

## 2026-12-20 - CSV export
- Batches page "Export CSV" button: downloads every batch in FEFO
  order (product, variant, lot, expiry date, days until expiry,
  status, quantity, location, note) for recall tracing, stock
  audits and backups. Merchant's own records only.
- npm run build PASS.

## 2026-12-17 - MVP
- Expiry & Batch Tracker MVP: batches per variant (lot number, expiry
  date, quantity, optional location/note), FEFO-sorted list with
  Expired / Expiring soon / OK badges, search by product or lot,
  quantity edit + delete, home stats (total / expiring / expired /
  units at risk) with expiring-soon FEFO list, settings (warning
  window 1-365 days default 30, product-page display toggle + label),
  theme app block showing nearest expiry from the `expiry`
  metafield (both Settings and block switches must be on). Free,
  unlimited products/batches/locations, no paid tier. Tracking aid
  only - no FEFO allocation at checkout, no expired-sale blocking.
- Scaffold: EPR Packaging Info (App #11) copy; Postgres/Prisma, GDPR
  webhooks, API 2026-04, esbuild cssMinify fix.
- Pending: Partner app + client_id, GitHub repo + push, hosting,
  portfolio card, dev-store test.

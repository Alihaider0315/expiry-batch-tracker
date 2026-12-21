# Expiry & Batch Tracker - free Shopify app

Track lot numbers and expiry dates for every product variant, sorted
FEFO (earliest expiry first), with expiring-soon warnings before stock
goes to waste. **Free and unlimited products, batches and locations**
- no caps, no paid tier.

## Why this exists

Shopify has no native lot, batch or expiry field, and no FEFO
(first-expiry-first-out) handling. Checked 2026-12-17: the leading
batch app (Freshly Batch Inventory, 4.8 stars / 46 reviews) caps its
free plan at 10 products / 500 orders / 1 location and charges
$199/month for multi-location; others start at $9.99-$10/month with
no free plan, or cap free use at 1 product / 10 lots a month. This
app does the core tracking job with no caps: unlimited everything,
free forever.

## What it does

- **Batches page** - add a batch per lot: product variant, lot/batch
  number, expiry date, quantity, optional location and note. Edit
  quantities, delete batches, search by product title or lot number,
  and export every batch as a FEFO-sorted CSV for recall tracing,
  stock audits and backups.
  The list is always FEFO-sorted with Expired / Expiring soon / OK
  badges.
- **Home dashboard** - total batches, expiring within your warning
  window, expired count, units at risk, and the expiring-soon list in
  FEFO order.
- **Settings** - warning window (1-365 days, default 30) and optional
  product-page display with your own label text (e.g. "Best before").
- **Theme app block** - optionally shows the nearest expiry date on
  the product page. It renders from a product metafield (namespace
  `expiry`, key `nearest_expiry`) written whenever batches change, so
  it works even if the app server is down. It shows only when you
  enabled display in Settings AND switched the block on in the theme
  editor; otherwise it renders nothing.

Scopes are minimal: `read_products` (list variants to attach batches
to) and `write_products` (save the nearest-expiry metafield). No
order or customer data is touched. GDPR compliance webhooks
(`customers/data_request`, `customers/redact`, `shop/redact`) are
wired; the app stores only the merchant's own batch records and
settings, erased on `shop/redact`.

## Honest caveat

This is a **tracking aid only**. It does **not** allocate FEFO stock
at checkout, does **not** block selling expired stock, does not
adjust Shopify inventory quantities, and does not handle recalls.
You remain responsible for stock rotation, removing expired stock,
recalls and regulatory compliance. Batch quantities are what you
enter - keep them updated as stock moves.

This app is not listed on the Shopify App Store yet; there is no
public install link.

## Setup

1. Install the app and open **Batches**; add your first batch.
2. Open **Settings** and set your warning window.
3. Optional: enable product-page display in Settings, then add the
   **Expiry & Batch Tracker** block to the product template in the
   theme editor and switch it on there.

## Development

Remix + Polaris + Prisma (Postgres), Shopify API 2026-04. See
HOSTING.md.

---

## Built by Ali Haider

Senior Full Stack Developer & WordPress expert from Karachi — founder of [Digitrix](https://digitrix.net) and [ToolsVato](https://toolsvato.com). 48+ live projects (24 WordPress/Shopify + 24 JavaScript/MERN), 7 free Shopify apps.

Hire me / see the full portfolio: [alihaiderdev.netlify.app](https://alihaiderdev.netlify.app/?utm_source=github&utm_medium=referral)

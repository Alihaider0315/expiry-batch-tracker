# Hosting — Expiry & Batch Tracker (Vercel + Neon Postgres)

This app is a Remix (Vite) Shopify app. Vercel auto-detects the Remix
framework when the GitHub repo is imported — no `vercel.json` is needed.
The `start` script in `package.json` (`remix-serve`) is only for
self-hosting and is ignored by Vercel.

## Vercel project settings

- **Framework Preset:** Remix (auto-detected)
- **Build Command (override):** `npx prisma generate && npx prisma migrate deploy && npm run build`
- **Root Directory:** repository root

## Environment variables (Vercel → Settings → Environment Variables)

Set these for the Production **and** Preview environments (Preview too,
so Dependabot preview deployments can build — learned on
preorder-manager, 2026-12-07). Names only — never commit values.

| Name | Value source |
| --- | --- |
| `SHOPIFY_API_KEY` | The app's public `client_id` from `shopify.app.toml` (filled in once the Partner app exists and the config is linked). |
| `SHOPIFY_API_SECRET` | Partner Dashboard → Apps → Expiry & Batch Tracker → Settings → Client secret. Never write this value in any file or chat. |
| `SHOPIFY_APP_URL` | The Vercel deployment URL. Only known after the first deploy — set it, then redeploy once. |
| `SCOPES` | Copy the scopes string from `shopify.app.toml`: `read_products,write_products` |
| `DATABASE_URL` | Neon Postgres connection string for this app's Neon database (pooled connection string is fine). |

## Database migrations

Migrations run as part of the Vercel build command above
(`prisma migrate deploy`). The initial Postgres migration lives in
`prisma/migrations/20261217000000_init_postgres/` (creates the `Session`
table used by `PrismaSessionStorage`, plus `Batch` and `ShopSettings`).

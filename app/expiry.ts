// Shared expiry/batch helpers + product metafield sync.
//
// Batches live in Postgres (Shopify has no native lot/expiry field).
// When batches change, the nearest future expiry date for the product
// is mirrored to a product metafield (namespace "expiry", key
// "nearest_expiry", plus "label") so the theme block can render it
// straight from Liquid with no server call. If the merchant has not
// enabled product-page display in Settings, or no future-dated batch
// remains, the metafields are cleared instead.
//
// Honest scope: this is a tracking aid. It does not allocate FEFO
// stock at checkout and does not block selling expired stock.

import prisma from "./db.server";

export const EXPIRY_NAMESPACE = "expiry";

export type BatchStatus = "expired" | "expiring" | "ok";

const DAY_MS = 24 * 60 * 60 * 1000;

// Start of today (UTC). Expiry dates are stored at UTC midnight, so
// a batch expiring today is "expiring soon", not yet "expired".
export function todayUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function batchStatus(expiryDate: Date, warnDays: number, now = new Date()): BatchStatus {
  const today = todayUtc(now).getTime();
  const expiry = todayUtc(expiryDate).getTime();
  if (expiry < today) return "expired";
  if (expiry <= today + warnDays * DAY_MS) return "expiring";
  return "ok";
}

export function daysUntil(expiryDate: Date, now = new Date()): number {
  return Math.round((todayUtc(expiryDate).getTime() - todayUtc(now).getTime()) / DAY_MS);
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getSettings(shop: string) {
  const settings = await prisma.shopSettings.findUnique({ where: { shop } });
  return {
    warnDays: settings?.warnDays ?? 30,
    showOnProductPage: settings?.showOnProductPage ?? false,
    labelText: settings?.labelText ?? "Best before",
  };
}

type AdminGraphql = (
  query: string,
  options?: { variables?: Record<string, unknown> },
) => Promise<Response>;

const METAFIELDS_SET = `#graphql
  mutation ExpiryMetafieldsSet($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors { field message }
    }
  }`;

const METAFIELDS_DELETE = `#graphql
  mutation ExpiryMetafieldsDelete($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) {
      userErrors { field message }
    }
  }`;

function userErrorMessage(gql: any, root: string): string | null {
  const errors = gql?.data?.[root]?.userErrors ?? gql?.errors;
  if (errors?.length) return errors.map((e: any) => e.message).join("; ");
  return null;
}

function productGid(productId: string): string {
  return productId.startsWith("gid://")
    ? productId
    : `gid://shopify/Product/${productId}`;
}

// Recompute and write (or clear) the nearest-expiry metafields for one
// product. Nearest = earliest expiry date that is today or later,
// across all variants/locations of the product, quantity > 0.
// Returns an error message or null.
export async function syncNearestExpiry(
  admin: { graphql: AdminGraphql },
  shop: string,
  productId: string,
): Promise<string | null> {
  const settings = await getSettings(shop);
  const ownerId = productGid(productId);

  let nearest: Date | null = null;
  if (settings.showOnProductPage) {
    const batch = await prisma.batch.findFirst({
      where: {
        shop,
        productId,
        quantity: { gt: 0 },
        expiryDate: { gte: todayUtc() },
      },
      orderBy: { expiryDate: "asc" },
    });
    nearest = batch?.expiryDate ?? null;
  }

  if (nearest) {
    const response = await admin.graphql(METAFIELDS_SET, {
      variables: {
        metafields: [
          {
            ownerId,
            namespace: EXPIRY_NAMESPACE,
            key: "nearest_expiry",
            type: "date",
            value: formatDate(nearest),
          },
          {
            ownerId,
            namespace: EXPIRY_NAMESPACE,
            key: "label",
            type: "single_line_text_field",
            value: settings.labelText.trim() || "Best before",
          },
        ],
      },
    });
    return userErrorMessage(await response.json(), "metafieldsSet");
  }

  const response = await admin.graphql(METAFIELDS_DELETE, {
    variables: {
      metafields: ["nearest_expiry", "label"].map((key) => ({
        ownerId,
        namespace: EXPIRY_NAMESPACE,
        key,
      })),
    },
  });
  return userErrorMessage(await response.json(), "metafieldsDelete");
}

// Resync every product that has batches (used after Settings change,
// e.g. display toggled on/off or label edited).
export async function syncAllProducts(
  admin: { graphql: AdminGraphql },
  shop: string,
): Promise<string | null> {
  const products = await prisma.batch.findMany({
    where: { shop },
    distinct: ["productId"],
    select: { productId: true },
  });
  for (const { productId } of products) {
    const error = await syncNearestExpiry(admin, shop, productId);
    if (error) return error;
  }
  return null;
}

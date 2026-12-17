import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // GDPR shop/redact: sent 48 hours after a shop uninstalls the app.
  // Erase everything this app stored for the shop: its sessions, batches and settings.
  // (Nearest-expiry metafields written to products belong to the
  // merchant's products and stay in their store, where they can
  // keep or delete them.)
  await db.session.deleteMany({ where: { shop } });
  await db.batch.deleteMany({ where: { shop } });
  await db.shopSettings.deleteMany({ where: { shop } });

  return new Response();
};

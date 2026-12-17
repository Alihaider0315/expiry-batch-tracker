import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // GDPR customers/data_request: Shopify notifies the app that a customer
  // has requested their personal data from the shop, and the app must tell
  // the shop what data it holds for that customer.
  // This app stores no customer personal data — only the merchant's own
  // batch/lot records and settings keyed by shop, and
  // nearest-expiry metafields on products. There
  // is nothing to export for a customer. Acknowledging with a 200
  // response is all that is required.
  return new Response();
};

import type { ActionFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // GDPR customers/redact: Shopify asks the app to erase the personal
  // data it holds for a customer. This app stores no customer personal
  // data — only the merchant's own batch/lot records and settings
  // keyed by shop, and expiry metafields on products. Nothing to redact.
  // Acknowledging with a 200 response is all that is required.
  return new Response();
};

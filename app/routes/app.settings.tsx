import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Form, useActionData, useLoaderData, useNavigation } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  Text,
  TextField,
  Button,
  Banner,
  Checkbox,
  InlineStack,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { useState } from "react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getSettings, syncAllProducts } from "../expiry";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return json({ settings: await getSettings(session.shop) });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const form = await request.formData();
  const warnDays = Number(form.get("warnDays"));
  const showOnProductPage = form.get("showOnProductPage") === "on";
  const labelText = String(form.get("labelText") || "").trim() || "Best before";

  if (!Number.isInteger(warnDays) || warnDays < 1 || warnDays > 365) {
    return json({ ok: false, message: "Warning window must be a whole number of days between 1 and 365." }, { status: 400 });
  }
  if (labelText.length > 60) {
    return json({ ok: false, message: "Label text must be 60 characters or less." }, { status: 400 });
  }

  await prisma.shopSettings.upsert({
    where: { shop: session.shop },
    create: { shop: session.shop, warnDays, showOnProductPage, labelText },
    update: { warnDays, showOnProductPage, labelText },
  });

  // Display toggle / label changes apply to product metafields now.
  const error = await syncAllProducts(admin, session.shop);
  return json({
    ok: !error,
    message: error
      ? `Settings saved, but updating product-page expiry failed: ${error}`
      : showOnProductPage
        ? "Settings saved. Nearest expiry dates are written to your products \u2014 add the Expiry & Batch Tracker block in the theme editor and switch it on there too."
        : "Settings saved. Product-page expiry display is off and any dates written to products have been cleared.",
  });
};

export default function Settings() {
  const { settings } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const [warnDays, setWarnDays] = useState(String(settings.warnDays));
  const [show, setShow] = useState(settings.showOnProductPage);
  const [labelText, setLabelText] = useState(settings.labelText);

  return (
    <Page>
      <TitleBar title="Settings" />
      <Layout>
        <Layout.Section>
          <BlockStack gap="400">
            {result && (
              <Banner tone={result.ok ? "success" : "critical"}>{result.message}</Banner>
            )}
            <Form method="post">
              <BlockStack gap="400">
                <Card>
                  <BlockStack gap="300">
                    <Text as="h2" variant="headingMd">Expiry warnings</Text>
                    <TextField
                      label="Warn when a batch expires within (days)"
                      name="warnDays"
                      type="number"
                      min={1}
                      max={365}
                      value={warnDays}
                      onChange={setWarnDays}
                      autoComplete="off"
                      helpText="Batches expiring within this window are flagged \u201cExpiring soon\u201d on Home and Batches."
                    />
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="300">
                    <Text as="h2" variant="headingMd">Product-page display (optional)</Text>
                    <Text as="p" tone="subdued">
                      When on, the nearest future expiry date for each
                      product is written to a product metafield and the
                      theme block can show it (for example \u201cBest
                      before: 2027-03-01\u201d). The block has its own
                      on/off switch in the theme editor \u2014 both must
                      be on. Display only: it does not reserve or
                      allocate stock.
                    </Text>
                    <Checkbox
                      label="Show nearest expiry date on product pages"
                      name="showOnProductPage"
                      checked={show}
                      onChange={setShow}
                    />
                    <TextField
                      label="Label text"
                      name="labelText"
                      value={labelText}
                      onChange={setLabelText}
                      autoComplete="off"
                      placeholder="Best before"
                    />
                  </BlockStack>
                </Card>
                <InlineStack>
                  <Button submit variant="primary" loading={busy}>Save settings</Button>
                </InlineStack>
              </BlockStack>
            </Form>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  Page,
  Layout,
  Text,
  Card,
  Button,
  BlockStack,
  List,
  InlineStack,
  Badge,
  Banner,
  DataTable,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { batchStatus, daysUntil, formatDate, getSettings } from "../expiry";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getSettings(session.shop);
  // FEFO order: earliest expiry first.
  const batches = await prisma.batch.findMany({
    where: { shop: session.shop },
    orderBy: { expiryDate: "asc" },
  });

  let expiring = 0;
  let expired = 0;
  let unitsAtRisk = 0;
  for (const batch of batches) {
    const status = batchStatus(batch.expiryDate, settings.warnDays);
    if (status === "expired") expired += 1;
    if (status === "expiring") expiring += 1;
    if (status !== "ok") unitsAtRisk += batch.quantity;
  }

  const soon = batches
    .filter((b) => batchStatus(b.expiryDate, settings.warnDays) !== "ok")
    .slice(0, 20)
    .map((b) => ({
      id: b.id,
      product: b.variantTitle && b.variantTitle !== "Default Title"
        ? `${b.productTitle} \u2014 ${b.variantTitle}` : b.productTitle,
      lotNumber: b.lotNumber,
      expiry: formatDate(b.expiryDate),
      days: daysUntil(b.expiryDate),
      quantity: b.quantity,
      locationName: b.locationName,
      status: batchStatus(b.expiryDate, settings.warnDays),
    }));

  return json({
    warnDays: settings.warnDays,
    total: batches.length,
    expiring,
    expired,
    unitsAtRisk,
    soon,
  });
};

export default function Index() {
  const { warnDays, total, expiring, expired, unitsAtRisk, soon } =
    useLoaderData<typeof loader>();

  const rows = soon.map((b) => [
    b.product,
    b.lotNumber,
    b.expiry,
    b.days < 0 ? `${-b.days} days ago` : b.days === 0 ? "Today" : `${b.days} days`,
    String(b.quantity),
    b.locationName || "\u2014",
    b.status === "expired" ? (
      <Badge key={b.id} tone="critical">Expired</Badge>
    ) : (
      <Badge key={b.id} tone="attention">Expiring soon</Badge>
    ),
  ]);

  return (
    <Page>
      <TitleBar title="Expiry & Batch Tracker" />
      <BlockStack gap="500">
        <Layout>
          <Layout.Section>
            <BlockStack gap="400">
              {expired > 0 && (
                <Banner tone="critical" title={`${expired} expired batch${expired === 1 ? "" : "es"}`}>
                  <Text as="p" variant="bodyMd">
                    Expired stock is still in your list below. This app
                    tracks batches \u2014 it does not block selling expired
                    stock, so remove or discount it yourself.
                  </Text>
                </Banner>
              )}
              <Card>
                <BlockStack gap="400">
                  <BlockStack gap="200">
                    <Text as="h2" variant="headingMd">
                      Track lot numbers and expiry dates, FEFO first
                    </Text>
                    <Text variant="bodyMd" as="p">
                      Shopify has no native lot, batch or expiry field.
                      Add each batch once \u2014 product variant, lot
                      number, expiry date, quantity, location \u2014 and
                      this app keeps them sorted earliest-expiry-first
                      (FEFO) and warns you before stock expires.
                    </Text>
                    <Text variant="bodyMd" as="p">
                      <b>Free and unlimited.</b> Other batch/expiry apps
                      cap their free plans (checked December 2026: 10
                      products, 1 location, or 10 lots a month) and
                      charge up to $199/month for multi-location. Here
                      there are no caps and no paid tier: unlimited
                      products, batches and locations.
                    </Text>
                  </BlockStack>
                  <InlineStack gap="300" wrap>
                    <Badge>{`${total} batches`}</Badge>
                    <Badge tone={expiring > 0 ? "attention" : undefined}>
                      {`${expiring} expiring within ${warnDays} days`}
                    </Badge>
                    <Badge tone={expired > 0 ? "critical" : undefined}>
                      {`${expired} expired`}
                    </Badge>
                    <Badge tone={unitsAtRisk > 0 ? "warning" : "success"}>
                      {`${unitsAtRisk} units at risk`}
                    </Badge>
                  </InlineStack>
                  <BlockStack gap="200">
                    <Text as="h3" variant="headingMd">Quick start</Text>
                    <List type="number">
                      <List.Item>Open Batches and add your first batch.</List.Item>
                      <List.Item>
                        Set your warning window in Settings (default 30 days).
                      </List.Item>
                      <List.Item>
                        Optional: turn on product-page display in Settings
                        and add the Expiry &amp; Batch Tracker block in the
                        theme editor to show the nearest expiry date.
                      </List.Item>
                    </List>
                  </BlockStack>
                  <InlineStack gap="300">
                    <Button variant="primary" url="/app/batches">Batches</Button>
                    <Button url="/app/settings">Settings</Button>
                  </InlineStack>
                </BlockStack>
              </Card>
              <Card>
                <BlockStack gap="300">
                  <Text as="h3" variant="headingMd">
                    Expiring soon &amp; expired (FEFO order)
                  </Text>
                  {soon.length === 0 ? (
                    <Text as="p" tone="subdued">
                      Nothing expiring within {warnDays} days and nothing
                      expired. Add batches on the Batches page to start
                      tracking.
                    </Text>
                  ) : (
                    <DataTable
                      columnContentTypes={["text", "text", "text", "text", "numeric", "text", "text"]}
                      headings={["Product", "Lot", "Expiry", "In", "Qty", "Location", "Status"]}
                      rows={rows}
                    />
                  )}
                  <Text as="p" variant="bodySm" tone="subdued">
                    Tracking aid only: this app does not allocate FEFO
                    stock at checkout and does not block selling expired
                    stock. You remain responsible for stock rotation,
                    recalls and compliance.
                  </Text>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}

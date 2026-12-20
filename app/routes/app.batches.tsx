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
  Select,
  Badge,
  InlineStack,
  Divider,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { useState } from "react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  batchStatus,
  daysUntil,
  formatDate,
  getSettings,
  syncNearestExpiry,
} from "../expiry";

const PRODUCTS_QUERY = `#graphql
  query ExpiryProducts {
    products(first: 50) {
      nodes {
        id
        title
        variants(first: 100) {
          nodes { id title }
        }
      }
    }
  }`;

function numericId(gid: string) {
  return gid.split("/").pop() ?? gid;
}

type VariantOption = { label: string; value: string };

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const settings = await getSettings(session.shop);
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  const response = await admin.graphql(PRODUCTS_QUERY);
  const gql: any = await response.json();
  const options: VariantOption[] = [];
  for (const product of gql?.data?.products?.nodes ?? []) {
    for (const variant of product.variants?.nodes ?? []) {
      options.push({
        label:
          variant.title && variant.title !== "Default Title"
            ? `${product.title} \u2014 ${variant.title}`
            : product.title,
        value: JSON.stringify({
          productId: numericId(product.id),
          variantId: numericId(variant.id),
          productTitle: product.title,
          variantTitle: variant.title ?? "",
        }),
      });
    }
  }

  // FEFO order: earliest expiry first.
  const batches = await prisma.batch.findMany({
    where: {
      shop: session.shop,
      ...(q
        ? {
            OR: [
              { productTitle: { contains: q, mode: "insensitive" as const } },
              { lotNumber: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { expiryDate: "asc" },
  });

  return json({
    options,
    q,
    warnDays: settings.warnDays,
    batches: batches.map((b) => ({
      id: b.id,
      product: b.variantTitle && b.variantTitle !== "Default Title"
        ? `${b.productTitle} \u2014 ${b.variantTitle}` : b.productTitle,
      lotNumber: b.lotNumber,
      expiry: formatDate(b.expiryDate),
      days: daysUntil(b.expiryDate),
      quantity: b.quantity,
      locationName: b.locationName,
      note: b.note,
      status: batchStatus(b.expiryDate, settings.warnDays),
    })),
  });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "add");

  if (intent === "delete" || intent === "quantity") {
    const id = String(form.get("id") || "");
    const batch = await prisma.batch.findFirst({
      where: { id, shop: session.shop },
    });
    if (!batch) return json({ ok: false, message: "Batch not found." }, { status: 404 });
    if (intent === "delete") {
      await prisma.batch.delete({ where: { id } });
    } else {
      const quantity = Number(form.get("quantity"));
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000000) {
        return json({ ok: false, message: "Quantity must be a whole number between 0 and 1,000,000." }, { status: 400 });
      }
      await prisma.batch.update({ where: { id }, data: { quantity } });
    }
    const error = await syncNearestExpiry(admin, session.shop, batch.productId);
    return json({
      ok: !error,
      message: error
        ? `Batch saved, but updating the product-page expiry failed: ${error}`
        : intent === "delete" ? "Batch deleted." : "Quantity updated.",
    });
  }

  // intent === "add"
  let parsed: { productId: string; variantId: string; productTitle: string; variantTitle: string };
  try {
    parsed = JSON.parse(String(form.get("variant") || ""));
  } catch {
    return json({ ok: false, message: "Please pick a product variant first." }, { status: 400 });
  }
  const lotNumber = String(form.get("lotNumber") || "").trim();
  const expiryRaw = String(form.get("expiryDate") || "").trim();
  const quantity = Number(form.get("quantity"));
  const locationName = String(form.get("locationName") || "").trim();
  const note = String(form.get("note") || "").trim();

  if (!lotNumber) return json({ ok: false, message: "Lot / batch number is required." }, { status: 400 });
  if (lotNumber.length > 100 || locationName.length > 100 || note.length > 500) {
    return json({ ok: false, message: "A field is too long (lot/location 100 characters, note 500)." }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryRaw) || Number.isNaN(Date.parse(`${expiryRaw}T00:00:00Z`))) {
    return json({ ok: false, message: "Expiry date must be a valid date (YYYY-MM-DD)." }, { status: 400 });
  }
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000000) {
    return json({ ok: false, message: "Quantity must be a whole number between 0 and 1,000,000." }, { status: 400 });
  }

  await prisma.batch.create({
    data: {
      shop: session.shop,
      productId: parsed.productId,
      variantId: parsed.variantId,
      productTitle: parsed.productTitle,
      variantTitle: parsed.variantTitle,
      lotNumber,
      expiryDate: new Date(`${expiryRaw}T00:00:00Z`),
      quantity,
      locationName,
      note,
    },
  });
  const error = await syncNearestExpiry(admin, session.shop, parsed.productId);
  return json({
    ok: !error,
    message: error
      ? `Batch added, but updating the product-page expiry failed: ${error}`
      : `Batch ${lotNumber} added for ${parsed.productTitle}.`,
  });
};

export default function BatchesPage() {
  const { options, q, warnDays, batches } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const [variant, setVariant] = useState(options[0]?.value ?? "");
  const [lotNumber, setLotNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [quantity, setQuantity] = useState("0");
  const [locationName, setLocationName] = useState("");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState(q);
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  return (
    <Page>
      <TitleBar title="Batches" />
      <Layout>
        <Layout.Section>
          <BlockStack gap="400">
            {result && (
              <Banner tone={result.ok ? "success" : "critical"}>{result.message}</Banner>
            )}
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingMd">Add a batch</Text>
                <Text as="p" tone="subdued">
                  One batch = one lot of one variant with one expiry date.
                  Unlimited products, batches and locations \u2014 free,
                  no paid tier.
                </Text>
                {options.length === 0 ? (
                  <Text as="p">
                    No products found in your store yet. Create a product
                    first, then come back to add its batches.
                  </Text>
                ) : (
                  <Form method="post">
                    <input type="hidden" name="intent" value="add" />
                    <BlockStack gap="300">
                      <Select label="Product variant" name="variant" options={options} value={variant} onChange={setVariant} />
                      <InlineStack gap="300" wrap>
                        <TextField label="Lot / batch number" name="lotNumber" value={lotNumber} onChange={setLotNumber} autoComplete="off" />
                        <TextField label="Expiry date" name="expiryDate" type="date" value={expiryDate} onChange={setExpiryDate} autoComplete="off" />
                        <TextField label="Quantity" name="quantity" type="number" min={0} value={quantity} onChange={setQuantity} autoComplete="off" />
                        <TextField label="Location (optional)" name="locationName" value={locationName} onChange={setLocationName} autoComplete="off" placeholder="e.g. Main warehouse" />
                      </InlineStack>
                      <TextField label="Note (optional)" name="note" value={note} onChange={setNote} autoComplete="off" />
                      <InlineStack>
                        <Button submit variant="primary" loading={busy}>Add batch</Button>
                      </InlineStack>
                    </BlockStack>
                  </Form>
                )}
              </BlockStack>
            </Card>
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between" blockAlign="center" wrap>
                  <Text as="h2" variant="headingMd">
                    Your batches (FEFO \u2014 earliest expiry first)
                  </Text>
                  <Button url="/app/batches/export">Export CSV</Button>
                </InlineStack>
                <Text as="p" tone="subdued">
                  Export downloads every batch (FEFO order) as CSV for
                  recall tracing, stock audits and backups.
                </Text>
                <Form method="get">
                  <InlineStack gap="300" blockAlign="end">
                    <TextField label="Search product or lot" name="q" value={search} onChange={setSearch} autoComplete="off" clearButton onClearButtonClick={() => setSearch("")} />
                    <Button submit>Search</Button>
                    {q && <Button url="/app/batches">Clear</Button>}
                  </InlineStack>
                </Form>
                {batches.length === 0 ? (
                  <Text as="p" tone="subdued">
                    {q ? `No batches match \u201c${q}\u201d.` : "No batches yet. Add your first batch above."}
                  </Text>
                ) : (
                  batches.map((b) => (
                    <BlockStack key={b.id} gap="200">
                      <Divider />
                      <InlineStack gap="300" wrap blockAlign="center">
                        <Text as="span" variant="bodyMd"><b>{b.product}</b></Text>
                        {b.status === "expired" ? (
                          <Badge tone="critical">Expired</Badge>
                        ) : b.status === "expiring" ? (
                          <Badge tone="attention">{`Expiring soon (\u2264${warnDays} days)`}</Badge>
                        ) : (
                          <Badge tone="success">OK</Badge>
                        )}
                      </InlineStack>
                      <Text as="p" variant="bodySm" tone="subdued">
                        Lot {b.lotNumber} \u00b7 Expires {b.expiry} (
                        {b.days < 0 ? `${-b.days} days ago` : b.days === 0 ? "today" : `in ${b.days} days`})
                        {b.locationName ? ` \u00b7 ${b.locationName}` : ""}
                        {b.note ? ` \u00b7 ${b.note}` : ""}
                      </Text>
                      <InlineStack gap="300" blockAlign="end">
                        <Form method="post">
                          <input type="hidden" name="intent" value="quantity" />
                          <input type="hidden" name="id" value={b.id} />
                          <InlineStack gap="200" blockAlign="end">
                            <TextField
                              label="Quantity"
                              name="quantity"
                              type="number"
                              min={0}
                              value={quantities[b.id] ?? String(b.quantity)}
                              onChange={(v) => setQuantities((prev) => ({ ...prev, [b.id]: v }))}
                              autoComplete="off"
                            />
                            <Button submit loading={busy}>Save qty</Button>
                          </InlineStack>
                        </Form>
                        <Form method="post">
                          <input type="hidden" name="intent" value="delete" />
                          <input type="hidden" name="id" value={b.id} />
                          <Button submit tone="critical" loading={busy}>Delete batch</Button>
                        </Form>
                      </InlineStack>
                    </BlockStack>
                  ))
                )}
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

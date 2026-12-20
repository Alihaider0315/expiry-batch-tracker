import type { LoaderFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { batchStatus, daysUntil, formatDate, getSettings } from "../expiry";

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Resource route: FEFO-sorted CSV of every batch, for recall tracing,
// stock audits and backups. Merchant's own records only.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getSettings(session.shop);
  const batches = await prisma.batch.findMany({
    where: { shop: session.shop },
    orderBy: { expiryDate: "asc" },
  });

  const header = [
    "Product",
    "Variant",
    "Lot / batch number",
    "Expiry date",
    "Days until expiry",
    "Status",
    "Quantity",
    "Location",
    "Note",
  ];
  const rows = batches.map((b) =>
    [
      b.productTitle,
      b.variantTitle === "Default Title" ? "" : b.variantTitle,
      b.lotNumber,
      formatDate(b.expiryDate),
      daysUntil(b.expiryDate),
      batchStatus(b.expiryDate, settings.warnDays),
      b.quantity,
      b.locationName,
      b.note,
    ]
      .map(csvCell)
      .join(","),
  );
  const csv = [header.map(csvCell).join(","), ...rows].join("\n") + "\n";
  const date = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="expiry-batches-${date}.csv"`,
    },
  });
};

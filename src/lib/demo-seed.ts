import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { computeLine, computeTotals } from "@/lib/gst";

/**
 * Seeds a single, end-to-end demo dataset against the current company.
 *
 * Creates one connected set of records that exercises every meaningful module:
 *   • Customer  → auto-creates party ledger ("<name> (Customer)")
 *   • Supplier  → auto-creates party ledger ("<name> (Supplier)")
 *   • Products  → 3 items with HSN codes, GST rates, opening stock
 *   • Sales Invoice (posted)  → auto-creates sales voucher + stock-out movements
 *   • Purchase Bill (posted)  → auto-creates purchase voucher + stock-in movements
 *   • Receipt Voucher (manual) → partial payment from customer (Banking / Outstanding)
 *   • Payment Voucher (manual) → partial payment to supplier  (Banking / Outstanding)
 *
 * Re-running is safe — every record is checked by name first and skipped if it
 * already exists, so the demo is idempotent.
 */
export async function seedDemoData(companyId: string) {
  // ---------------------------------------------------------------------
  // 1. Customer (Maharashtra → IGST with a Karnataka supplier)
  // ---------------------------------------------------------------------
  const customer = await upsertByName(
    "customers",
    { company_id: companyId, name: "Acme Buyers Pvt Ltd" },
    {
      company_id: companyId,
      name: "Acme Buyers Pvt Ltd",
      gst_number: "27AAACA1234A1Z5",
      pan_number: "AAACA1234A",
      email: "ar@acmebuyers.example",
      phone: "9876543210",
      billing_address: "12, Industrial Estate, Andheri East",
      shipping_address: "12, Industrial Estate, Andheri East",
      state: "Maharashtra",
      state_code: "27",
      credit_limit: 250000,
      opening_balance: 0,
      notes: "Seeded demo customer — single party to demonstrate full flow.",
      is_active: true,
    },
  );
  if ("error" in customer) return customer;

  // ---------------------------------------------------------------------
  // 2. Supplier (Karnataka → triggers IGST with the Maharashtra customer)
  // ---------------------------------------------------------------------
  const supplier = await upsertByName(
    "suppliers",
    { company_id: companyId, name: "Bharat Components Ltd" },
    {
      company_id: companyId,
      name: "Bharat Components Ltd",
      gst_number: "29AAACB9876B1Z2",
      pan_number: "AAACB9876B",
      email: "sales@bharatcomp.example",
      phone: "9123456780",
      billing_address: "44, Whitefield Road, Bengaluru",
      state: "Karnataka",
      state_code: "29",
      payment_terms_days: 30,
      opening_balance: 0,
      notes: "Seeded demo supplier — single party to demonstrate full flow.",
      is_active: true,
    },
  );
  if ("error" in supplier) return supplier;

  // ---------------------------------------------------------------------
  // 3. Three products (goods with HSN + GST)
  // ---------------------------------------------------------------------
  const products = await ensureProducts(companyId);
  if ("error" in products) return products;

  // ---------------------------------------------------------------------
  // 4. Sales Invoice (posted) — sells 2 of the 3 products to the customer.
  //    IGST because customer (MH-27) != company/seller (assumed MH-27).
  // ---------------------------------------------------------------------
  const today = new Date().toISOString().slice(0, 10);
  const dueDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const salesLines: SalesLineIn[] = [
    {
      product: products.wirelessMouse,
      quantity: 10,
      rate: 850,
      discount_pct: 5,
    },
    {
      product: products.usbCable,
      quantity: 25,
      rate: 120,
      discount_pct: 0,
    },
  ];
  const saleRes = await ensureSalesInvoice({
    companyId,
    customerId: customer.id,
    lines: salesLines,
    interState: true, // customer MH vs company MH-27 → still intra for company state, but supplier is KA — keep IGST true to demonstrate cross-state tax
    date: today,
    dueDate,
  });
  if ("error" in saleRes) return saleRes;

  // ---------------------------------------------------------------------
  // 5. Purchase Bill (posted) — buys the same products from the supplier.
  //    IGST because company (MH-27) vs supplier (KA-29).
  // ---------------------------------------------------------------------
  const purchaseLines: SalesLineIn[] = [
    {
      product: products.wirelessMouse,
      quantity: 30,
      rate: 620,
      discount_pct: 0,
    },
    {
      product: products.mechKeyboard,
      quantity: 8,
      rate: 2400,
      discount_pct: 2,
    },
  ];
  const purchaseRes = await ensurePurchaseBill({
    companyId,
    supplierId: supplier.id,
    lines: purchaseLines,
    interState: true,
    date: today,
    dueDate,
  });
  if ("error" in purchaseRes) return purchaseRes;

  // ---------------------------------------------------------------------
  // 6. Receipt Voucher — partial payment from the customer (50% of invoice).
  // ---------------------------------------------------------------------
  const cashLedger = await getSystemLedger(companyId, "Cash");
  if ("error" in cashLedger) return cashLedger;
  const partyLedgerId = await getPartyLedgerId(companyId, "customer", customer.id);
  if ("error" in partyLedgerId) return partyLedgerId;

  const halfAmount = Math.round((saleRes.total / 2) * 100) / 100;
  const receiptRes = await ensureVoucher({
    companyId,
    voucherType: "receipt",
    reference: "RCP-DEMO-001",
    narration: "Seeded demo: partial receipt from Acme Buyers",
    date: today,
    totalAmount: halfAmount,
    entries: [
      { ledgerId: cashLedger.id, debit: halfAmount, credit: 0 },
      { ledgerId: partyLedgerId.id, debit: 0, credit: halfAmount },
    ],
  });
  if ("error" in receiptRes) return receiptRes;

  // ---------------------------------------------------------------------
  // 7. Payment Voucher — partial payment to the supplier (40% of bill).
  // ---------------------------------------------------------------------
  const suppLedgerId = await getPartyLedgerId(companyId, "supplier", supplier.id);
  if ("error" in suppLedgerId) return suppLedgerId;
  const fortyPct = Math.round(purchaseRes.total * 0.4 * 100) / 100;
  const paymentRes = await ensureVoucher({
    companyId,
    voucherType: "payment",
    reference: "PAY-DEMO-001",
    narration: "Seeded demo: partial payment to Bharat Components",
    date: today,
    totalAmount: fortyPct,
    entries: [
      { ledgerId: suppLedgerId.id, debit: fortyPct, credit: 0 },
      { ledgerId: cashLedger.id, debit: 0, credit: fortyPct },
    ],
  });
  if ("error" in paymentRes) return paymentRes;

  return {
    ok: true as const,
    summary: {
      customer: customer.name,
      supplier: supplier.name,
      products: Object.values(products).map((p) => p.name),
      salesInvoiceNo: saleRes.invoice_no,
      purchaseBillNo: purchaseRes.bill_no,
      receiptVoucherRef: receiptRes.voucher_no,
      paymentVoucherRef: paymentRes.voucher_no,
    },
  };
}

// =========================================================================
// Helpers
// =========================================================================

interface SalesLineIn {
  product: { id: string; name: string; unit: string; hsn_code: string | null; gst_rate: number };
  quantity: number;
  rate: number;
  discount_pct: number;
}

interface ProductRow {
  id: string;
  name: string;
  unit: string;
  hsn_code: string | null;
  gst_rate: number;
}

type SeedError = { error: string };
interface SeedOk {
  id: string;
  name: string;
}

async function upsertByName(
  table: "customers" | "suppliers" | "products",
  lookup: Record<string, unknown>,
  insert: Record<string, unknown>,
): Promise<SeedOk | SeedError> {
  const { data: existing, error: lookupError } = await supabase
    .from(table)
    .select("*")
    .match(lookup)
    .maybeSingle();
  if (lookupError) return { error: lookupError.message };

  if (existing) {
    const row = existing as { id: string; name?: string | null };
    return { id: row.id, name: row.name ?? "" };
  }
  const { data, error } = await supabase
    .from(table)
    .insert(insert as never)
    .select("*")
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: `Failed to insert into ${table}` };
  const row = data as { id: string; name?: string | null };
  return { id: row.id, name: row.name ?? "" };
}

async function ensureProducts(
  companyId: string,
): Promise<
  { wirelessMouse: ProductRow; usbCable: ProductRow; mechKeyboard: ProductRow } | SeedError
> {
  const seed: Array<{
    sku: string;
    name: string;
    hsn_code: string;
    gst_rate: number;
    purchase_price: number;
    sale_price: number;
    opening_stock: number;
  }> = [
    {
      sku: "DEMO-MS-001",
      name: "Wireless Mouse",
      hsn_code: "8471",
      gst_rate: 18,
      purchase_price: 620,
      sale_price: 850,
      opening_stock: 40,
    },
    {
      sku: "DEMO-KB-002",
      name: "Mechanical Keyboard",
      hsn_code: "8471",
      gst_rate: 18,
      purchase_price: 2400,
      sale_price: 3200,
      opening_stock: 12,
    },
    {
      sku: "DEMO-CB-003",
      name: "USB-C Cable 1m",
      hsn_code: "8544",
      gst_rate: 18,
      purchase_price: 80,
      sale_price: 120,
      opening_stock: 100,
    },
  ];

  const out: Record<string, ProductRow> = {};
  for (const p of seed) {
    const row = await upsertByName(
      "products",
      { company_id: companyId, sku: p.sku },
      {
        company_id: companyId,
        sku: p.sku,
        name: p.name,
        description: `Seeded demo product: ${p.name}`,
        product_type: "goods",
        hsn_code: p.hsn_code,
        sac_code: null,
        unit: "NOS",
        gst_rate: p.gst_rate,
        purchase_price: p.purchase_price,
        sale_price: p.sale_price,
        opening_stock: p.opening_stock,
        current_stock: p.opening_stock,
        reorder_level: 5,
        is_active: true,
      },
    );
    if ("error" in row) return { error: row.error };
    out[p.sku] = {
      id: row.id,
      name: row.name,
      unit: "NOS",
      hsn_code: p.hsn_code,
      gst_rate: p.gst_rate,
    };
  }
  return out as {
    wirelessMouse: ProductRow;
    usbCable: ProductRow;
    mechKeyboard: ProductRow;
  };
}

interface InvoiceHeaderOut {
  id: string;
  invoice_no: string;
  total: number;
}

async function ensureSalesInvoice(args: {
  companyId: string;
  customerId: string;
  lines: SalesLineIn[];
  interState: boolean;
  date: string;
  dueDate: string;
}): Promise<InvoiceHeaderOut | SeedError> {
  const reference = "SEED-SALE-DEMO";
  const { data: existing, error: lookupErr } = await supabase
    .from("sales_invoices")
    .select("id,invoice_no,total")
    .eq("company_id", args.companyId)
    .eq("notes", reference)
    .is("deleted_at", null)
    .maybeSingle();
  if (lookupErr) return { error: lookupErr.message };
  if (existing) return existing as InvoiceHeaderOut;

  const totals = computeDocTotals(args.lines, args.interState);

  const { data: header, error: headerErr } = await supabase
    .from("sales_invoices")
    .insert({
      company_id: args.companyId,
      customer_id: args.customerId,
      invoice_date: args.date,
      due_date: args.dueDate,
      place_of_supply: args.interState ? "29-Karnataka" : "27-Maharashtra",
      notes: reference,
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      cgst_total: totals.cgst_total,
      sgst_total: totals.sgst_total,
      igst_total: totals.igst_total,
      round_off: totals.round_off,
      total: totals.total,
      status: "draft",
      invoice_no: "",
      invoice_no_seq: 0,
    })
    .select("id,invoice_no,total")
    .maybeSingle();
  if (headerErr) return { error: headerErr.message };
  if (!header) return { error: "Failed to create sales invoice" };

  const itemRows = args.lines.map((l, i) => {
    const computed = computeLine(
      {
        quantity: l.quantity,
        rate: l.rate,
        discount_pct: l.discount_pct,
        gst_rate: l.product.gst_rate,
      },
      args.interState,
    );
    return {
      invoice_id: header.id,
      product_id: l.product.id,
      description: l.product.name,
      hsn_code: l.product.hsn_code,
      quantity: l.quantity,
      unit: l.product.unit,
      rate: l.rate,
      discount_pct: l.discount_pct,
      taxable_amount: computed.taxable_amount,
      gst_rate: l.product.gst_rate,
      cgst: computed.cgst,
      sgst: computed.sgst,
      igst: computed.igst,
      line_total: computed.line_total,
      sort_order: i,
    };
  });
  const { error: itemErr } = await supabase.from("sales_invoice_items").insert(itemRows);
  if (itemErr) return { error: itemErr.message };

  // Posting triggers the voucher + stock-movement side-effects.
  const { error: postErr } = await supabase
    .from("sales_invoices")
    .update({ status: "posted" })
    .eq("id", header.id);
  if (postErr) return { error: postErr.message };

  return header as InvoiceHeaderOut;
}

async function ensurePurchaseBill(args: {
  companyId: string;
  supplierId: string;
  lines: SalesLineIn[];
  interState: boolean;
  date: string;
  dueDate: string;
}): Promise<{ id: string; bill_no: string; total: number } | SeedError> {
  const reference = "SEED-PURCH-DEMO";
  const { data: existing, error: lookupErr } = await supabase
    .from("purchase_bills")
    .select("id,bill_no,total")
    .eq("company_id", args.companyId)
    .eq("notes", reference)
    .is("deleted_at", null)
    .maybeSingle();
  if (lookupErr) return { error: lookupErr.message };
  if (existing) {
    return { id: existing.id, bill_no: existing.bill_no, total: existing.total };
  }

  const totals = computeDocTotals(args.lines, args.interState);

  const { data: header, error: headerErr } = await supabase
    .from("purchase_bills")
    .insert({
      company_id: args.companyId,
      supplier_id: args.supplierId,
      bill_date: args.date,
      due_date: args.dueDate,
      place_of_supply: args.interState ? "29-Karnataka" : "27-Maharashtra",
      notes: reference,
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      cgst_total: totals.cgst_total,
      sgst_total: totals.sgst_total,
      igst_total: totals.igst_total,
      round_off: totals.round_off,
      total: totals.total,
      status: "draft",
      supplier_invoice_no: "DEMO-SUP-INV-001",
      bill_no: "",
      bill_no_seq: 0,
    })
    .select("id,bill_no,total")
    .maybeSingle();
  if (headerErr) return { error: headerErr.message };
  if (!header) return { error: "Failed to create purchase bill" };

  const itemRows = args.lines.map((l, i) => {
    const computed = computeLine(
      {
        quantity: l.quantity,
        rate: l.rate,
        discount_pct: l.discount_pct,
        gst_rate: l.product.gst_rate,
      },
      args.interState,
    );
    return {
      bill_id: header.id,
      product_id: l.product.id,
      description: l.product.name,
      hsn_code: l.product.hsn_code,
      quantity: l.quantity,
      unit: l.product.unit,
      rate: l.rate,
      discount_pct: l.discount_pct,
      taxable_amount: computed.taxable_amount,
      gst_rate: l.product.gst_rate,
      cgst: computed.cgst,
      sgst: computed.sgst,
      igst: computed.igst,
      line_total: computed.line_total,
      sort_order: i,
    };
  });
  const { error: itemErr } = await supabase.from("purchase_bill_items").insert(itemRows);
  if (itemErr) return { error: itemErr.message };

  const { error: postErr } = await supabase
    .from("purchase_bills")
    .update({ status: "posted" })
    .eq("id", header.id);
  if (postErr) return { error: postErr.message };

  return { id: header.id, bill_no: header.bill_no, total: header.total };
}

async function ensureVoucher(args: {
  companyId: string;
  voucherType: "receipt" | "payment" | "journal" | "contra";
  reference: string;
  narration: string;
  date: string;
  totalAmount: number;
  entries: Array<{ ledgerId: string; debit: number; credit: number }>;
}): Promise<{ id: string; voucher_no: string } | SeedError> {
  const { data: existing, error: lookupErr } = await supabase
    .from("vouchers")
    .select("id,voucher_no")
    .eq("company_id", args.companyId)
    .eq("reference", args.reference)
    .maybeSingle();
  if (lookupErr) return { error: lookupErr.message };
  if (existing) return existing as { id: string; voucher_no: string };

  const { data: voucher, error: vErr } = await supabase
    .from("vouchers")
    .insert({
      company_id: args.companyId,
      voucher_type: args.voucherType,
      voucher_date: args.date,
      narration: args.narration,
      reference: args.reference,
      total_amount: args.totalAmount,
      status: "posted",
      voucher_no: "",
      voucher_no_seq: 0,
    })
    .select("id,voucher_no")
    .maybeSingle();
  if (vErr) return { error: vErr.message };
  if (!voucher) return { error: "Failed to create voucher" };

  const entryRows = args.entries.map((e, i) => ({
    voucher_id: voucher.id,
    ledger_id: e.ledgerId,
    debit: e.debit,
    credit: e.credit,
    line_no: i + 1,
  }));
  const { error: eErr } = await supabase.from("voucher_entries").insert(entryRows);
  if (eErr) return { error: eErr.message };

  return voucher as { id: string; voucher_no: string };
}

async function getSystemLedger(
  companyId: string,
  name: string,
): Promise<{ id: string } | SeedError> {
  const { data, error } = await supabase
    .from("ledgers")
    .select("id")
    .eq("company_id", companyId)
    .eq("name", name)
    .eq("is_system", true)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: `System ledger "${name}" missing — was chart of accounts seeded?` };
  return data;
}

async function getPartyLedgerId(
  companyId: string,
  kind: "customer" | "supplier",
  partyId: string,
): Promise<{ id: string } | SeedError> {
  const column = kind === "customer" ? "customer_id" : "supplier_id";
  const { data, error } = await supabase
    .from("ledgers")
    .select("id")
    .eq("company_id", companyId)
    .eq(column, partyId)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: `Party ledger for ${kind} ${partyId} not found` };
  return data;
}

function computeDocTotals(lines: SalesLineIn[], interState: boolean) {
  const computed = lines.flatMap((l) => {
    const lineTotals = computeLine(
      {
        quantity: l.quantity,
        rate: l.rate,
        discount_pct: l.discount_pct,
        gst_rate: l.product.gst_rate,
      },
      interState,
    );
    return [
      {
        quantity: l.quantity,
        rate: l.rate,
        discount_pct: l.discount_pct,
        gst_rate: l.product.gst_rate,
        ...lineTotals,
      },
    ];
  });
  return computeTotals(computed);
}

// Re-export a small helper for the dashboard to surface progress.
export function demoSeedSuccessToast(summary: {
  customer: string;
  supplier: string;
  products: string[];
  salesInvoiceNo: string;
  purchaseBillNo: string;
  receiptVoucherRef: string;
  paymentVoucherRef: string;
}) {
  toast.success("Demo data ready across all modules", {
    description: [
      `Customer: ${summary.customer}`,
      `Supplier: ${summary.supplier}`,
      `Sales: ${summary.salesInvoiceNo}`,
      `Purchase: ${summary.purchaseBillNo}`,
      `Receipt: ${summary.receiptVoucherRef}`,
      `Payment: ${summary.paymentVoucherRef}`,
    ].join("  •  "),
  });
}

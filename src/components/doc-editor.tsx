import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { Company } from "@/lib/auth";
import { formatINR } from "@/lib/india";
import { computeLine, computeTotals, stateCodeFromGstin, type LineComputed } from "@/lib/gst";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

type Kind = "sales" | "purchase";

interface Party {
  id: string;
  name: string;
  gst_number: string | null;
  state_code: string | null;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  unit: string;
  hsn_code: string | null;
  sac_code: string | null;
  sale_price: number;
  purchase_price: number;
  gst_rate: number;
  product_type: "goods" | "service";
}

interface Line {
  product_id: string | null;
  description: string;
  hsn_code: string;
  quantity: number;
  unit: string;
  rate: number;
  discount_pct: number;
  gst_rate: number;
}

type SalesInvoiceRow = Database["public"]["Tables"]["sales_invoices"]["Row"];
type PurchaseBillRow = Database["public"]["Tables"]["purchase_bills"]["Row"];
type SalesInvoiceItemRow = Database["public"]["Tables"]["sales_invoice_items"]["Row"];
type PurchaseBillItemRow = Database["public"]["Tables"]["purchase_bill_items"]["Row"];

const emptyLine = (): Line => ({
  product_id: null,
  description: "",
  hsn_code: "",
  quantity: 1,
  unit: "NOS",
  rate: 0,
  discount_pct: 0,
  gst_rate: 18,
});

export interface DocEditorProps {
  kind: Kind;
  company: Company;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  existingId?: string | null;
  onSaved: () => void;
}

export function DocEditor({
  kind,
  company,
  open,
  onOpenChange,
  existingId,
  onSaved,
}: DocEditorProps) {
  const isSales = kind === "sales";
  const partyTable = isSales ? "customers" : "suppliers";
  const docTable = isSales ? "sales_invoices" : "purchase_bills";
  const itemTable = isSales ? "sales_invoice_items" : "purchase_bill_items";
  const partyFk = isSales ? "customer_id" : "supplier_id";
  const dateField = isSales ? "invoice_date" : "bill_date";
  const noField = isSales ? "invoice_no" : "bill_no";

  const [parties, setParties] = useState<Party[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [partyId, setPartyId] = useState<string>("");
  const [docDate, setDocDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState<string>("");
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  const companyStateCode = stateCodeFromGstin(company.gst_number);
  const selectedParty = parties.find((p) => p.id === partyId);
  const interState = useMemo(() => {
    if (!companyStateCode || !selectedParty?.state_code) return false;
    return companyStateCode !== selectedParty.state_code;
  }, [companyStateCode, selectedParty]);

  const computedLines: (Line & LineComputed)[] = lines.map((l) => ({
    ...l,
    ...computeLine(l, interState),
  }));
  const totals = computeTotals(computedLines);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      setLoading(true);
      const [{ data: ps }, { data: pr }] = await Promise.all([
        supabase
          .from(partyTable)
          .select("id,name,gst_number,state_code")
          .eq("company_id", company.id)
          .is("deleted_at", null)
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("products")
          .select(
            "id,sku,name,unit,hsn_code,sac_code,sale_price,purchase_price,gst_rate,product_type",
          )
          .eq("company_id", company.id)
          .is("deleted_at", null)
          .eq("is_active", true)
          .order("name"),
      ]);
      setParties((ps ?? []) as Party[]);
      setProducts((pr ?? []) as Product[]);

      if (existingId) {
        if (isSales) {
          const { data: doc } = await supabase
            .from("sales_invoices")
            .select("*")
            .eq("id", existingId)
            .maybeSingle();
          const { data: items } = await supabase
            .from("sales_invoice_items")
            .select("*")
            .eq("invoice_id", existingId)
            .order("sort_order");
          if (doc) {
            setPartyId(doc.customer_id);
            setDocDate(doc.invoice_date);
            setDueDate(doc.due_date ?? "");
            setNotes(doc.notes ?? "");
          }
          if (items && items.length) {
            setLines(
              items.map((i: SalesInvoiceItemRow) => ({
                product_id: i.product_id,
                description: i.description,
                hsn_code: i.hsn_code ?? "",
                quantity: Number(i.quantity),
                unit: i.unit,
                rate: Number(i.rate),
                discount_pct: Number(i.discount_pct),
                gst_rate: Number(i.gst_rate),
              })),
            );
          }
        } else {
          const { data: doc } = await supabase
            .from("purchase_bills")
            .select("*")
            .eq("id", existingId)
            .maybeSingle();
          const { data: items } = await supabase
            .from("purchase_bill_items")
            .select("*")
            .eq("bill_id", existingId)
            .order("sort_order");
          if (doc) {
            setPartyId(doc.supplier_id);
            setDocDate(doc.bill_date);
            setDueDate(doc.due_date ?? "");
            setNotes(doc.notes ?? "");
            setSupplierInvoiceNo(doc.supplier_invoice_no ?? "");
          }
          if (items && items.length) {
            setLines(
              items.map((i: PurchaseBillItemRow) => ({
                product_id: i.product_id,
                description: i.description,
                hsn_code: i.hsn_code ?? "",
                quantity: Number(i.quantity),
                unit: i.unit,
                rate: Number(i.rate),
                discount_pct: Number(i.discount_pct),
                gst_rate: Number(i.gst_rate),
              })),
            );
          }
        }
      } else {
        setPartyId("");
        setDocDate(new Date().toISOString().slice(0, 10));
        setDueDate("");
        setNotes("");
        setSupplierInvoiceNo("");
        setLines([emptyLine()]);
      }
      setLoading(false);
    })();
  }, [open, existingId, company.id, partyTable, docTable, itemTable, dateField, partyFk, isSales]);

  const setLine = (idx: number, patch: Partial<Line>) => {
    setLines((arr) => arr.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const pickProduct = (idx: number, productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setLine(idx, {
      product_id: p.id,
      description: p.name,
      hsn_code: p.hsn_code ?? p.sac_code ?? "",
      unit: p.unit,
      rate: Number(isSales ? p.sale_price : p.purchase_price),
      gst_rate: Number(p.gst_rate),
    });
  };

  const save = async (postIt: boolean) => {
    if (!partyId) {
      toast.error(isSales ? "Select customer" : "Select supplier");
      return;
    }
    const valid = computedLines.filter(
      (l) => l.description.trim() && l.quantity > 0 && l.rate >= 0,
    );
    if (valid.length === 0) {
      toast.error("Add at least one line item");
      return;
    }

    setSaving(true);
    try {
      const placeOfSupply = selectedParty?.state_code ?? companyStateCode;
      let docId = existingId ?? null;
      if (isSales) {
        const header = {
          company_id: company.id,
          customer_id: partyId,
          invoice_date: docDate,
          due_date: dueDate || null,
          place_of_supply: placeOfSupply,
          notes: notes || null,
          subtotal: totals.subtotal,
          discount_total: totals.discount_total,
          cgst_total: totals.cgst_total,
          sgst_total: totals.sgst_total,
          igst_total: totals.igst_total,
          round_off: totals.round_off,
          total: totals.total,
          status: "draft" as const,
          invoice_no: "",
          invoice_no_seq: 0,
        };
        if (docId) {
          const { error } = await supabase.from("sales_invoices").update(header).eq("id", docId);
          if (error) throw error;
          await supabase.from("sales_invoice_items").delete().eq("invoice_id", docId);
        } else {
          const { data, error } = await supabase
            .from("sales_invoices")
            .insert(header)
            .select("id")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw new Error("Save failed");
          docId = data.id;
        }
      } else {
        const header = {
          company_id: company.id,
          supplier_id: partyId,
          bill_date: docDate,
          due_date: dueDate || null,
          place_of_supply: placeOfSupply,
          notes: notes || null,
          subtotal: totals.subtotal,
          discount_total: totals.discount_total,
          cgst_total: totals.cgst_total,
          sgst_total: totals.sgst_total,
          igst_total: totals.igst_total,
          round_off: totals.round_off,
          total: totals.total,
          status: "draft" as const,
          supplier_invoice_no: supplierInvoiceNo || null,
          bill_no: "",
          bill_no_seq: 0,
        };
        if (docId) {
          const { error } = await supabase.from("purchase_bills").update(header).eq("id", docId);
          if (error) throw error;
          await supabase.from("purchase_bill_items").delete().eq("bill_id", docId);
        } else {
          const { data, error } = await supabase
            .from("purchase_bills")
            .insert(header)
            .select("id")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw new Error("Save failed");
          docId = data.id;
        }
      }

      const itemRows = valid.map((l, i) => ({
        [isSales ? "invoice_id" : "bill_id"]: docId,
        product_id: l.product_id,
        description: l.description,
        hsn_code: l.hsn_code || null,
        quantity: l.quantity,
        unit: l.unit,
        rate: l.rate,
        discount_pct: l.discount_pct,
        taxable_amount: l.taxable_amount,
        gst_rate: l.gst_rate,
        cgst: l.cgst,
        sgst: l.sgst,
        igst: l.igst,
        line_total: l.line_total,
        sort_order: i,
      }));
      const { error: itemErr } = await supabase
        .from(isSales ? "sales_invoice_items" : "purchase_bill_items")
        .insert(itemRows);
      if (itemErr) throw itemErr;

      if (postIt) {
        const { error: postErr } = await supabase
          .from(isSales ? "sales_invoices" : "purchase_bills")
          .update({ status: "posted" })
          .eq("id", docId);
        if (postErr) throw postErr;
      }
      toast.success(postIt ? "Posted successfully" : "Saved as draft");
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {existingId ? "Edit " : "New "}
            {isSales ? "Sales Invoice" : "Purchase Bill"}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <Label>{isSales ? "Customer" : "Supplier"} *</Label>
                <Select value={partyId} onValueChange={setPartyId}>
                  <SelectTrigger>
                    <SelectValue placeholder={`Select ${isSales ? "customer" : "supplier"}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {parties.length === 0 && (
                      <div className="px-2 py-1 text-xs text-muted-foreground">
                        None — add one first
                      </div>
                    )}
                    {parties.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                        {p.state_code ? ` · ${p.state_code}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{isSales ? "Invoice Date" : "Bill Date"}</Label>
                <Input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
              </div>
              <div>
                <Label>Due Date</Label>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
              {!isSales && (
                <div className="md:col-span-2">
                  <Label>Supplier Invoice No.</Label>
                  <Input
                    value={supplierInvoiceNo}
                    onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                    placeholder="As printed on supplier's invoice"
                  />
                </div>
              )}
              <div className="md:col-span-2 flex items-end">
                <div className="rounded border border-border bg-muted/40 px-3 py-2 text-xs">
                  GST Type:{" "}
                  <span className="font-semibold">
                    {interState ? "Inter-state (IGST)" : "Intra-state (CGST+SGST)"}
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase">
                  <tr>
                    <th className="px-2 py-2 text-left">Item</th>
                    <th className="px-2 py-2 text-left">HSN/SAC</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">Rate</th>
                    <th className="px-2 py-2 text-right">Disc%</th>
                    <th className="px-2 py-2 text-right">GST%</th>
                    <th className="px-2 py-2 text-right">Taxable</th>
                    <th className="px-2 py-2 text-right">Tax</th>
                    <th className="px-2 py-2 text-right">Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {computedLines.map((l, idx) => (
                    <tr key={idx} className="border-t border-border align-top">
                      <td className="px-2 py-1.5">
                        <Select
                          value={l.product_id ?? ""}
                          onValueChange={(v) => pickProduct(idx, v)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Pick product" />
                          </SelectTrigger>
                          <SelectContent>
                            {products.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.sku} · {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          className="mt-1 h-8 text-xs"
                          placeholder="Description"
                          value={l.description}
                          onChange={(e) => setLine(idx, { description: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          className="h-8 w-24 text-xs"
                          value={l.hsn_code}
                          onChange={(e) => setLine(idx, { hsn_code: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          className="h-8 w-20 text-right text-xs tabular-nums"
                          type="number"
                          step="0.001"
                          value={l.quantity}
                          onChange={(e) => setLine(idx, { quantity: Number(e.target.value) })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          className="h-8 w-24 text-right text-xs tabular-nums"
                          type="number"
                          step="0.01"
                          value={l.rate}
                          onChange={(e) => setLine(idx, { rate: Number(e.target.value) })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          className="h-8 w-16 text-right text-xs tabular-nums"
                          type="number"
                          step="0.01"
                          value={l.discount_pct}
                          onChange={(e) => setLine(idx, { discount_pct: Number(e.target.value) })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Select
                          value={String(l.gst_rate)}
                          onValueChange={(v) => setLine(idx, { gst_rate: Number(v) })}
                        >
                          <SelectTrigger className="h-8 w-20 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {[0, 0.25, 3, 5, 12, 18, 28].map((r) => (
                              <SelectItem key={r} value={String(r)}>
                                {r}%
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {formatINR(l.taxable_amount)}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-xs">
                        {interState
                          ? `IGST ${formatINR(l.igst)}`
                          : `${formatINR(l.cgst)} + ${formatINR(l.sgst)}`}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums font-semibold">
                        {formatINR(l.line_total)}
                      </td>
                      <td className="px-2 py-1.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          type="button"
                          onClick={() =>
                            setLines((arr) =>
                              arr.length > 1 ? arr.filter((_, i) => i !== idx) : arr,
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setLines((a) => [...a, emptyLine()])}
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Add line
              </Button>
              <div className="w-72 space-y-1 text-sm tabular-nums">
                <Row label="Subtotal" value={formatINR(totals.subtotal)} />
                {totals.discount_total > 0 && (
                  <Row label="Discount" value={`- ${formatINR(totals.discount_total)}`} />
                )}
                {interState ? (
                  <Row label="IGST" value={formatINR(totals.igst_total)} />
                ) : (
                  <>
                    <Row label="CGST" value={formatINR(totals.cgst_total)} />
                    <Row label="SGST" value={formatINR(totals.sgst_total)} />
                  </>
                )}
                <Row label="Round Off" value={formatINR(totals.round_off)} />
                <div className="mt-1 flex justify-between border-t border-border pt-1 text-base font-bold">
                  <span>Total</span>
                  <span>{formatINR(totals.total)}</span>
                </div>
              </div>
            </div>

            <div>
              <Label>Notes</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={() => void save(false)} disabled={saving}>
            {saving && <Loader2 className="mr-1 h-3 w-3 animate-spin" />} Save Draft
          </Button>
          <Button onClick={() => void save(true)} disabled={saving}>
            {saving && <Loader2 className="mr-1 h-3 w-3 animate-spin" />} Save &amp; Post
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="text-foreground">{value}</span>
    </div>
  );
}

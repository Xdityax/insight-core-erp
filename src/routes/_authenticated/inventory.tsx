import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  Boxes,
  Plus,
  Pencil,
  Trash2,
  Search,
  ArrowUpDown,
  AlertTriangle,
  History,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatINR, formatQty } from "@/lib/india";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PageHeader, EmptyState, NoCompany } from "@/components/page-header";

export const Route = createFileRoute("/_authenticated/inventory")({
  head: () => ({ meta: [{ title: "Inventory · SmartERP" }] }),
  component: InventoryPage,
});

type ProductType = "goods" | "service";

interface Product {
  id: string;
  company_id: string;
  sku: string;
  name: string;
  description: string | null;
  product_type: ProductType;
  hsn_code: string | null;
  sac_code: string | null;
  unit: string;
  gst_rate: number;
  sale_price: number;
  purchase_price: number;
  opening_stock: number;
  current_stock: number;
  reorder_level: number;
  is_active: boolean;
}

interface Movement {
  id: string;
  movement_type: "opening" | "purchase" | "sale" | "adjustment" | "return_in" | "return_out";
  quantity: number;
  unit_cost: number;
  reference: string | null;
  notes: string | null;
  movement_date: string;
  created_at: string;
}

const productSchema = z.object({
  sku: z.string().trim().min(1, "SKU required").max(40),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  product_type: z.enum(["goods", "service"]),
  hsn_code: z.string().trim().max(10).optional().or(z.literal("")),
  sac_code: z.string().trim().max(10).optional().or(z.literal("")),
  unit: z.string().trim().min(1).max(10),
  gst_rate: z.coerce.number().min(0).max(28),
  sale_price: z.coerce.number().min(0),
  purchase_price: z.coerce.number().min(0),
  opening_stock: z.coerce.number().min(0),
  reorder_level: z.coerce.number().min(0),
});
type ProductForm = z.infer<typeof productSchema>;

const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];
const PAGE_SIZE = 20;

function InventoryPage() {
  const { currentCompany } = useAuth();
  const [rows, setRows] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [lowOnly, setLowOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjustFor, setAdjustFor] = useState<Product | null>(null);
  const [historyFor, setHistoryFor] = useState<Product | null>(null);

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    let q = supabase
      .from("products")
      .select("*", { count: "exact" })
      .eq("company_id", currentCompany.id)
      .is("deleted_at", null)
      .order("name", { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (search.trim()) {
      q = q.or(`name.ilike.%${search}%,sku.ilike.%${search}%,hsn_code.ilike.%${search}%`);
    }
    const { data, error, count } = await q;
    if (error) toast.error(error.message);
    let result = (data ?? []) as Product[];
    if (lowOnly) {
      result = result.filter(
        (p) => p.product_type === "goods" && Number(p.current_stock) <= Number(p.reorder_level),
      );
    }
    setRows(result);
    setTotal(count ?? 0);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCompany?.id, page, search, lowOnly]);

  if (!currentCompany) return <NoCompany />;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        subtitle={`${total} item${total === 1 ? "" : "s"} in ${currentCompany.name}`}
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> New product
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value);
            }}
            placeholder="Search name, SKU, HSN…"
            className="pl-8"
          />
        </div>
        <Button
          variant={lowOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setLowOnly((v) => !v)}
        >
          <AlertTriangle className="mr-1 h-4 w-4" />
          Low stock only
        </Button>
      </div>

      {loading ? (
        <div className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Boxes className="h-10 w-10" />}
          title={search || lowOnly ? "No matches" : "No products yet"}
          description={
            search || lowOnly ? "Try a different filter." : "Add your first product or service."
          }
          action={
            !search && !lowOnly ? (
              <Button
                onClick={() => {
                  setEditing(null);
                  setOpen(true);
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> New product
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">HSN/SAC</th>
                <th className="px-4 py-3 text-right">GST</th>
                <th className="px-4 py-3 text-right">Sale ₹</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => {
                const low =
                  p.product_type === "goods" && Number(p.current_stock) <= Number(p.reorder_level);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3 tabular text-xs font-mono">{p.sku}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{p.name}</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {p.product_type}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular text-xs">{p.hsn_code || p.sac_code || "—"}</td>
                    <td className="px-4 py-3 text-right tabular text-xs">{Number(p.gst_rate)}%</td>
                    <td className="px-4 py-3 text-right tabular text-xs">
                      {formatINR(p.sale_price)}
                    </td>
                    <td className="px-4 py-3 text-right tabular text-xs">
                      {p.product_type === "service" ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span className={low ? "font-semibold text-destructive" : ""}>
                          {formatQty(p.current_stock, p.unit)}
                          {low && (
                            <span
                              className="ml-1 inline-flex items-center"
                              title={`Reorder at ${p.reorder_level}`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {p.product_type === "goods" && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setAdjustFor(p)}
                              title="Adjust stock"
                            >
                              <ArrowUpDown className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setHistoryFor(p)}
                              title="Movements"
                            >
                              <History className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(p);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <DeleteBtn product={p} onDone={load} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page + 1} / {pages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page + 1 >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <ProductDialog
        open={open}
        onOpenChange={setOpen}
        editing={editing}
        companyId={currentCompany.id}
        onSaved={async () => {
          setOpen(false);
          await load();
        }}
      />
      {adjustFor && (
        <AdjustDialog
          product={adjustFor}
          companyId={currentCompany.id}
          onClose={() => setAdjustFor(null)}
          onSaved={async () => {
            setAdjustFor(null);
            await load();
          }}
        />
      )}
      {historyFor && <HistoryDialog product={historyFor} onClose={() => setHistoryFor(null)} />}
    </div>
  );
}

function ProductDialog({
  open,
  onOpenChange,
  editing,
  companyId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Product | null;
  companyId: string;
  onSaved: () => void;
}) {
  const form = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    values: editing
      ? {
          sku: editing.sku,
          name: editing.name,
          description: editing.description ?? "",
          product_type: editing.product_type,
          hsn_code: editing.hsn_code ?? "",
          sac_code: editing.sac_code ?? "",
          unit: editing.unit,
          gst_rate: Number(editing.gst_rate),
          sale_price: Number(editing.sale_price),
          purchase_price: Number(editing.purchase_price),
          opening_stock: Number(editing.opening_stock),
          reorder_level: Number(editing.reorder_level),
        }
      : {
          sku: "",
          name: "",
          description: "",
          product_type: "goods",
          hsn_code: "",
          sac_code: "",
          unit: "NOS",
          gst_rate: 18,
          sale_price: 0,
          purchase_price: 0,
          opening_stock: 0,
          reorder_level: 0,
        },
  });

  const ptype = form.watch("product_type");

  const onSubmit = async (v: ProductForm) => {
    const payload = {
      company_id: companyId,
      sku: v.sku.toUpperCase(),
      name: v.name,
      description: v.description || null,
      product_type: v.product_type,
      hsn_code: v.product_type === "goods" ? v.hsn_code || null : null,
      sac_code: v.product_type === "service" ? v.sac_code || null : null,
      unit: v.unit,
      gst_rate: v.gst_rate,
      sale_price: v.sale_price,
      purchase_price: v.purchase_price,
      opening_stock: v.product_type === "goods" ? v.opening_stock : 0,
      reorder_level: v.product_type === "goods" ? v.reorder_level : 0,
    };
    if (editing) {
      // Don't change opening_stock on edit — would double-count via trigger
      const { opening_stock: _ignored, ...rest } = payload;
      void _ignored;
      const { error } = await supabase.from("products").update(rest).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Product updated");
    } else {
      const { error } = await supabase.from("products").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Product created");
    }
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl transform scale-[0.7]">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit product" : "New product"}</DialogTitle>
          <DialogDescription>Stock movements are tracked automatically.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Field label="Type">
              <Select
                value={ptype}
                onValueChange={(v) => form.setValue("product_type", v as ProductType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="goods">Goods</SelectItem>
                  <SelectItem value="service">Service</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="SKU" required error={form.formState.errors.sku?.message}>
              <Input
                {...form.register("sku")}
                placeholder="SKU-001"
                className="tabular uppercase font-mono"
              />
            </Field>
            <Field label="Unit">
              <Input {...form.register("unit")} placeholder="NOS / KG / LTR" />
            </Field>
          </div>
          <Field label="Name" required error={form.formState.errors.name?.message}>
            <Input {...form.register("name")} />
          </Field>
          <Field label="Description">
            <Textarea rows={2} {...form.register("description")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {ptype === "goods" ? (
              <Field label="HSN code">
                <Input {...form.register("hsn_code")} placeholder="e.g. 8471" className="tabular" />
              </Field>
            ) : (
              <Field label="SAC code">
                <Input {...form.register("sac_code")} placeholder="e.g. 9954" className="tabular" />
              </Field>
            )}
            <Field label="GST rate (%)">
              <Select
                value={String(form.watch("gst_rate") ?? 18)}
                onValueChange={(v) => form.setValue("gst_rate", Number(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GST_RATES.map((r) => (
                    <SelectItem key={r} value={String(r)}>
                      {r}%
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sale price (₹)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...form.register("sale_price")}
                className="tabular"
              />
            </Field>
            <Field label="Purchase price (₹)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...form.register("purchase_price")}
                className="tabular"
              />
            </Field>
          </div>
          {ptype === "goods" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={editing ? "Opening stock (locked after create)" : "Opening stock"}>
                <Input
                  type="number"
                  step="0.001"
                  min="0"
                  disabled={!!editing}
                  {...form.register("opening_stock")}
                  className="tabular"
                />
              </Field>
              <Field label="Reorder level">
                <Input
                  type="number"
                  step="0.001"
                  min="0"
                  {...form.register("reorder_level")}
                  className="tabular"
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {editing ? "Save changes" : "Create product"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const adjustSchema = z.object({
  movement_type: z.enum(["purchase", "sale", "adjustment", "return_in", "return_out"]),
  quantity: z.coerce.number().refine((n) => n !== 0, "Quantity cannot be zero"),
  unit_cost: z.coerce.number().min(0),
  reference: z.string().trim().max(60).optional().or(z.literal("")),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
  movement_date: z.string().min(1),
});
type AdjustForm = z.infer<typeof adjustSchema>;

function AdjustDialog({
  product,
  companyId,
  onClose,
  onSaved,
}: {
  product: Product;
  companyId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const form = useForm<AdjustForm>({
    resolver: zodResolver(adjustSchema),
    defaultValues: {
      movement_type: "adjustment",
      quantity: 0,
      unit_cost: Number(product.purchase_price),
      reference: "",
      notes: "",
      movement_date: new Date().toISOString().slice(0, 10),
    },
  });

  const onSubmit = async (v: AdjustForm) => {
    const { error } = await supabase.from("stock_movements").insert({
      company_id: companyId,
      product_id: product.id,
      movement_type: v.movement_type,
      quantity: v.quantity,
      unit_cost: v.unit_cost,
      reference: v.reference || null,
      notes: v.notes || null,
      movement_date: v.movement_date,
    });
    if (error) return toast.error(error.message);
    toast.success("Stock movement recorded");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md transform scale-[0.7]">
        <DialogHeader>
          <DialogTitle>Adjust stock · {product.name}</DialogTitle>
          <DialogDescription>
            Current:{" "}
            <span className="tabular font-semibold">
              {formatQty(product.current_stock, product.unit)}
            </span>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          <Field label="Movement">
            <Select
              value={form.watch("movement_type")}
              onValueChange={(v) =>
                form.setValue("movement_type", v as AdjustForm["movement_type"])
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="purchase">Purchase (+)</SelectItem>
                <SelectItem value="sale">Sale (−)</SelectItem>
                <SelectItem value="return_in">Sales return (+)</SelectItem>
                <SelectItem value="return_out">Purchase return (−)</SelectItem>
                <SelectItem value="adjustment">Adjustment (signed)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={`Quantity (${product.unit})`}
              error={form.formState.errors.quantity?.message}
            >
              <Input
                type="number"
                step="0.001"
                {...form.register("quantity")}
                className="tabular"
              />
            </Field>
            <Field label="Unit cost (₹)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...form.register("unit_cost")}
                className="tabular"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input type="date" {...form.register("movement_date")} />
            </Field>
            <Field label="Reference">
              <Input {...form.register("reference")} placeholder="INV-001" />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea rows={2} {...form.register("notes")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              Record movement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const [rows, setRows] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase
        .from("stock_movements")
        .select("*")
        .eq("product_id", product.id)
        .order("movement_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) toast.error(error.message);
      setRows((data ?? []) as Movement[]);
      setLoading(false);
    })();
  }, [product.id]);

  const sign = (m: Movement) => {
    if (m.movement_type === "adjustment") return Number(m.quantity);
    return ["opening", "purchase", "return_in"].includes(m.movement_type)
      ? Number(m.quantity)
      : -Number(m.quantity);
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl transform scale-[0.7]">
        <DialogHeader>
          <DialogTitle>Stock movements · {product.name}</DialogTitle>
          <DialogDescription>
            Current stock:{" "}
            <span className="tabular font-semibold">
              {formatQty(product.current_stock, product.unit)}
            </span>
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No movements recorded.
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted/80 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((m) => {
                  const d = sign(m);
                  return (
                    <tr key={m.id}>
                      <td className="px-3 py-2 tabular text-xs">{m.movement_date}</td>
                      <td className="px-3 py-2 text-xs capitalize">
                        {m.movement_type.replace("_", " ")}
                      </td>
                      <td className="px-3 py-2 text-xs">{m.reference ?? "—"}</td>
                      <td
                        className={`px-3 py-2 text-right tabular text-xs font-semibold ${d >= 0 ? "text-success" : "text-destructive"}`}
                      >
                        {d >= 0 ? "+" : ""}
                        {formatQty(d, product.unit)}
                      </td>
                      <td className="px-3 py-2 text-right tabular text-xs">
                        {formatINR(m.unit_cost)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label className="text-xs">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      <div className="mt-1">{children}</div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

function DeleteBtn({ product, onDone }: { product: Product; onDone: () => void }) {
  const onConfirm = async () => {
    const { error } = await supabase
      .from("products")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", product.id);
    if (error) return toast.error(error.message);
    toast.success("Product deleted");
    onDone();
  };
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{product.name}"?</AlertDialogTitle>
          <AlertDialogDescription>
            Soft delete. Movement history is preserved.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

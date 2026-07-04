import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Users, Plus, Pencil, Trash2, Search } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { GST_REGEX, PAN_REGEX, INDIAN_STATES, formatINR } from "@/lib/india";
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

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({ meta: [{ title: "Customers · SmartERP" }] }),
  component: CustomersPage,
});

interface Customer {
  id: string;
  company_id: string;
  name: string;
  gst_number: string | null;
  pan_number: string | null;
  email: string | null;
  phone: string | null;
  billing_address: string | null;
  shipping_address: string | null;
  state: string | null;
  state_code: string | null;
  credit_limit: number;
  opening_balance: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

const schema = z.object({
  name: z.string().trim().min(2, "Name too short").max(120),
  gst_number: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || GST_REGEX.test(v), "Invalid GSTIN"),
  pan_number: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || PAN_REGEX.test(v), "Invalid PAN"),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  state_code: z.string().optional().or(z.literal("")),
  billing_address: z.string().trim().max(500).optional().or(z.literal("")),
  shipping_address: z.string().trim().max(500).optional().or(z.literal("")),
  credit_limit: z.coerce.number().min(0),
  opening_balance: z.coerce.number(),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});
type FormVals = z.infer<typeof schema>;

const PAGE_SIZE = 20;

function CustomersPage() {
  const { currentCompany } = useAuth();
  const [rows, setRows] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    let q = supabase
      .from("customers")
      .select("*", { count: "exact" })
      .eq("company_id", currentCompany.id)
      .is("deleted_at", null)
      .order("name", { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (search.trim()) {
      q = q.or(
        `name.ilike.%${search}%,gst_number.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%`,
      );
    }
    const { data, error, count } = await q;
    if (error) toast.error(error.message);
    setRows((data ?? []) as Customer[]);
    setTotal(count ?? 0);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCompany?.id, page, search]);

  if (!currentCompany) return <NoCompany />;

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        subtitle={`${total} customer${total === 1 ? "" : "s"} in ${currentCompany.name}`}
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> New customer
          </Button>
        }
      />

      <div className="flex items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value);
            }}
            placeholder="Search name, GSTIN, phone, email…"
            className="pl-8"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" />}
          title={search ? "No matches" : "No customers yet"}
          description={
            search ? "Try a different search." : "Add your first customer to start invoicing."
          }
          action={
            !search ? (
              <Button
                onClick={() => {
                  setEditing(null);
                  setOpen(true);
                }}
              >
                <Plus className="mr-1 h-4 w-4" /> New customer
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">GSTIN</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-right">Opening Bal</th>
                <th className="px-4 py-3 text-right">Credit Limit</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{c.name}</div>
                    {c.email && <div className="text-xs text-muted-foreground">{c.email}</div>}
                  </td>
                  <td className="px-4 py-3 tabular text-xs">{c.gst_number ?? "—"}</td>
                  <td className="px-4 py-3 text-xs">
                    {INDIAN_STATES.find((s) => s.code === c.state_code)?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3 tabular text-xs">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular text-xs">
                    {formatINR(c.opening_balance)}
                  </td>
                  <td className="px-4 py-3 text-right tabular text-xs">
                    {formatINR(c.credit_limit)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(c);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <DeleteBtn customer={c} onDone={load} />
                    </div>
                  </td>
                </tr>
              ))}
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

      <CustomerDialog
        open={open}
        onOpenChange={setOpen}
        editing={editing}
        companyId={currentCompany.id}
        onSaved={async () => {
          setOpen(false);
          await load();
        }}
      />
    </div>
  );
}

function CustomerDialog({
  open,
  onOpenChange,
  editing,
  companyId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Customer | null;
  companyId: string;
  onSaved: () => void;
}) {
  const form = useForm<FormVals>({
    resolver: zodResolver(schema),
    values: editing
      ? {
          name: editing.name,
          gst_number: editing.gst_number ?? "",
          pan_number: editing.pan_number ?? "",
          email: editing.email ?? "",
          phone: editing.phone ?? "",
          state_code: editing.state_code ?? "",
          billing_address: editing.billing_address ?? "",
          shipping_address: editing.shipping_address ?? "",
          credit_limit: Number(editing.credit_limit ?? 0),
          opening_balance: Number(editing.opening_balance ?? 0),
          notes: editing.notes ?? "",
        }
      : {
          name: "Demo Customer",
          gst_number: "27AAACA1234A1Z5",
          pan_number: "AAACA1234A",
          email: "demo.customer@example.com",
          phone: "9876543210",
          state_code: "27",
          billing_address: "Demo Market Road, Mumbai",
          shipping_address: "Demo Market Road, Mumbai",
          credit_limit: 50000,
          opening_balance: 1000,
          notes: "Seeded demo customer — test data.",
        },
  });

  const onSubmit = async (v: FormVals) => {
    const state = INDIAN_STATES.find((s) => s.code === v.state_code);
    const payload = {
      company_id: companyId,
      name: v.name,
      gst_number: v.gst_number || null,
      pan_number: v.pan_number || null,
      email: v.email || null,
      phone: v.phone || null,
      state_code: v.state_code || null,
      state: state?.name ?? null,
      billing_address: v.billing_address || null,
      shipping_address: v.shipping_address || null,
      credit_limit: v.credit_limit,
      opening_balance: v.opening_balance,
      notes: v.notes || null,
    };
    if (editing) {
      const { error } = await supabase.from("customers").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Customer updated");
    } else {
      const { error } = await supabase.from("customers").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Customer created");
    }
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl transform scale-[0.7]">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit customer" : "New customer"}</DialogTitle>
          <DialogDescription>GSTIN, PAN, and state are validated.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          <Field label="Customer name" required error={form.formState.errors.name?.message}>
            <Input {...form.register("name")} placeholder="Acme Buyers Pvt Ltd" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="GSTIN" error={form.formState.errors.gst_number?.message}>
              <Input
                {...form.register("gst_number")}
                placeholder="22AAAAA0000A1Z5"
                className="tabular uppercase"
              />
            </Field>
            <Field label="PAN" error={form.formState.errors.pan_number?.message}>
              <Input
                {...form.register("pan_number")}
                placeholder="ABCDE1234F"
                className="tabular uppercase"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email" error={form.formState.errors.email?.message}>
              <Input type="email" {...form.register("email")} />
            </Field>
            <Field label="Phone">
              <Input {...form.register("phone")} />
            </Field>
          </div>
          <Field label="State">
            <Select
              value={form.watch("state_code") ?? ""}
              onValueChange={(v) => form.setValue("state_code", v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select state" />
              </SelectTrigger>
              <SelectContent>
                {INDIAN_STATES.map((s) => (
                  <SelectItem key={s.code} value={s.code}>
                    {s.code} · {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Billing address">
            <Textarea rows={2} {...form.register("billing_address")} />
          </Field>
          <Field label="Shipping address">
            <Textarea rows={2} {...form.register("shipping_address")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Opening balance (₹)">
              <Input
                type="number"
                step="0.01"
                {...form.register("opening_balance")}
                className="tabular"
              />
            </Field>
            <Field label="Credit limit (₹)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...form.register("credit_limit")}
                className="tabular"
              />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea rows={2} {...form.register("notes")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {editing ? "Save changes" : "Create customer"}
            </Button>
          </DialogFooter>
        </form>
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

function DeleteBtn({ customer, onDone }: { customer: Customer; onDone: () => void }) {
  const onConfirm = async () => {
    const { error } = await supabase
      .from("customers")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", customer.id);
    if (error) return toast.error(error.message);
    toast.success("Customer deleted");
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
          <AlertDialogTitle>Delete "{customer.name}"?</AlertDialogTitle>
          <AlertDialogDescription>
            This soft-deletes the customer. History is preserved.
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

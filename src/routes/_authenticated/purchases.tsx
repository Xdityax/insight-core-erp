import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { ShoppingCart, Plus, Pencil, Trash2, Search, Ban, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatINR } from "@/lib/india";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader, EmptyState, NoCompany } from "@/components/page-header";
import { DocEditor } from "@/components/doc-editor";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/purchases")({
  head: () => ({ meta: [{ title: "Purchases · SmartERP" }] }),
  component: PurchasesPage,
});

interface BillRow {
  id: string;
  bill_no: string;
  bill_date: string;
  due_date: string | null;
  supplier_invoice_no: string | null;
  status: "draft" | "posted" | "cancelled";
  total: number;
  supplier_id: string;
  suppliers?: { name: string } | null;
}

function PurchasesPage() {
  const { currentCompany } = useAuth();
  const [rows, setRows] = useState<BillRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!currentCompany) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("purchase_bills")
      .select(
        "id,bill_no,bill_date,due_date,supplier_invoice_no,status,total,supplier_id,suppliers(name)",
      )
      .eq("company_id", currentCompany.id)
      .is("deleted_at", null)
      .order("bill_date", { ascending: false })
      .order("bill_no_seq", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []) as BillRow[]);
    setLoading(false);
  }, [currentCompany]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!currentCompany) {
    return (
      <div className="space-y-6">
        <PageHeader title="Purchases" />
        <NoCompany />
      </div>
    );
  }

  const filtered = rows.filter(
    (r) =>
      !search ||
      r.bill_no.toLowerCase().includes(search.toLowerCase()) ||
      r.supplier_invoice_no?.toLowerCase().includes(search.toLowerCase()) ||
      r.suppliers?.name?.toLowerCase().includes(search.toLowerCase()),
  );

  const openNew = () => {
    setEditingId(null);
    setEditorOpen(true);
  };
  const openEdit = (id: string) => {
    setEditingId(id);
    setEditorOpen(true);
  };

  const doCancel = async (id: string) => {
    const { error } = await supabase
      .from("purchase_bills")
      .update({ status: "cancelled" })
      .eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Bill cancelled");
      void load();
    }
    setConfirmCancel(null);
  };
  const doDelete = async (id: string) => {
    const { error } = await supabase
      .from("purchase_bills")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      void load();
    }
    setConfirmDelete(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        subtitle="Supplier bills with auto GST, stock-in posting, and ITC tracking"
        actions={
          <Button onClick={openNew}>
            <Plus className="mr-1 h-4 w-4" /> New Bill
          </Button>
        }
      />

      <div className="flex items-center gap-2">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search bill / supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="ml-auto text-xs text-muted-foreground">{filtered.length} bill(s)</div>
      </div>

      {loading ? (
        <div className="rounded border border-border p-8 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-10 w-10" />}
          title="No purchase bills yet"
          description="Record your first supplier bill. Stock-in is posted automatically."
          action={
            <Button onClick={openNew}>
              <Plus className="mr-1 h-4 w-4" /> New Bill
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Bill #</th>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Supplier</th>
                <th className="px-3 py-2 text-left">Supplier Inv.</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-3 py-2 font-mono font-semibold">{r.bill_no}</td>
                  <td className="px-3 py-2 tabular-nums">{r.bill_date}</td>
                  <td className="px-3 py-2">{r.suppliers?.name ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {r.supplier_invoice_no ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold">
                    {formatINR(r.total)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openEdit(r.id)}
                        disabled={r.status === "cancelled"}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {r.status === "posted" && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setConfirmCancel(r.id)}
                          title="Cancel & reverse stock"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setConfirmDelete(r.id)}
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DocEditor
        kind="purchase"
        company={currentCompany}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        existingId={editingId}
        onSaved={load}
      />

      <AlertDialog open={!!confirmCancel} onOpenChange={(v) => !v && setConfirmCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel bill?</AlertDialogTitle>
            <AlertDialogDescription>
              Stock-in movements created by this bill will be reversed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmCancel && doCancel(confirmCancel)}>
              Cancel Bill
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete bill?</AlertDialogTitle>
            <AlertDialogDescription>Soft delete — kept for audit.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && doDelete(confirmDelete)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatusBadge({ status }: { status: "draft" | "posted" | "cancelled" }) {
  if (status === "posted")
    return (
      <Badge className="bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15">
        <CheckCircle2 className="mr-1 h-3 w-3" /> Posted
      </Badge>
    );
  if (status === "cancelled")
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Cancelled
      </Badge>
    );
  return <Badge variant="secondary">Draft</Badge>;
}

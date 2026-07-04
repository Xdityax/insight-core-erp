import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BookOpen, Plus, Trash2, FileText, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatINR } from "@/lib/india";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, NoCompany, EmptyState } from "@/components/page-header";

export const Route = createFileRoute("/_authenticated/accounting")({
  head: () => ({ meta: [{ title: "Accounting · SmartERP" }] }),
  component: AccountingPage,
});

type Nature = "assets" | "liabilities" | "income" | "expense" | "equity";
type VType = "journal" | "payment" | "receipt" | "contra" | "sales" | "purchase";

interface LedgerGroup {
  id: string;
  name: string;
  nature: Nature;
  parent_id: string | null;
  is_system: boolean;
}
interface Ledger {
  id: string;
  name: string;
  group_id: string;
  opening_balance: number;
  opening_balance_type: "debit" | "credit";
  is_system: boolean;
  customer_id: string | null;
  supplier_id: string | null;
  bank_account_no: string | null;
  bank_name: string | null;
  ifsc: string | null;
}
interface Voucher {
  id: string;
  voucher_no: string;
  voucher_type: VType;
  voucher_date: string;
  narration: string | null;
  total_amount: number;
  reference: string | null;
}
interface VoucherEntry {
  id: string;
  ledger_id: string;
  debit: number;
  credit: number;
  narration: string | null;
}

function AccountingPage() {
  const { currentCompany } = useAuth();
  if (!currentCompany) return <NoCompany />;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounting"
        subtitle={`${currentCompany.name} · Chart of Accounts, Ledgers & Vouchers`}
      />
      <Tabs defaultValue="ledgers">
        <TabsList>
          <TabsTrigger value="ledgers">Chart of Accounts</TabsTrigger>
          <TabsTrigger value="vouchers">Vouchers</TabsTrigger>
        </TabsList>
        <TabsContent value="ledgers" className="mt-4">
          <LedgersTab companyId={currentCompany.id} />
        </TabsContent>
        <TabsContent value="vouchers" className="mt-4">
          <VouchersTab companyId={currentCompany.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------------- LEDGERS TAB ---------------- */
function LedgersTab({ companyId }: { companyId: string }) {
  const [groups, setGroups] = useState<LedgerGroup[]>([]);
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [balances, setBalances] = useState<Record<string, { dr: number; cr: number }>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");

  const load = async () => {
    setLoading(true);
    const [g, l, e] = await Promise.all([
      supabase.from("ledger_groups").select("*").eq("company_id", companyId).order("name"),
      supabase.from("ledgers").select("*").eq("company_id", companyId).order("name"),
      supabase
        .from("voucher_entries")
        .select("ledger_id,debit,credit,vouchers!inner(company_id,status)")
        .eq("vouchers.company_id", companyId),
    ]);
    setGroups((g.data ?? []) as LedgerGroup[]);
    setLedgers((l.data ?? []) as Ledger[]);
    const bal: Record<string, { dr: number; cr: number }> = {};
    (
      (e.data ?? []) as {
        ledger_id: string;
        debit: number;
        credit: number;
        vouchers: { status: string };
      }[]
    ).forEach((r) => {
      if (r.vouchers?.status === "cancelled") return;
      const cur = bal[r.ledger_id] ?? { dr: 0, cr: 0 };
      cur.dr += Number(r.debit) || 0;
      cur.cr += Number(r.credit) || 0;
      bal[r.ledger_id] = cur;
    });
    setBalances(bal);
    setLoading(false);
  };
  useEffect(() => {
    void load();
  }, [companyId]);

  const closing = (l: Ledger) => {
    const b = balances[l.id] ?? { dr: 0, cr: 0 };
    const op = l.opening_balance_type === "debit" ? l.opening_balance : -l.opening_balance;
    return op + b.dr - b.cr; // +ve = Dr, -ve = Cr
  };

  const grouped = useMemo(() => {
    const filt = ledgers.filter(
      (l) => !filter || l.name.toLowerCase().includes(filter.toLowerCase()),
    );
    const byGroup: Record<string, Ledger[]> = {};
    filt.forEach((l) => {
      (byGroup[l.group_id] ??= []).push(l);
    });
    return groups
      .map((g) => ({ group: g, items: byGroup[g.id] ?? [] }))
      .filter((x) => x.items.length > 0)
      .sort((a, b) => a.group.name.localeCompare(b.group.name));
  }, [groups, ledgers, filter]);

  const remove = async (id: string) => {
    if (!confirm("Delete this ledger? Vouchers using it will block deletion.")) return;
    const { error } = await supabase.from("ledgers").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      void load();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-72">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search ledgers..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="pl-8"
          />
        </div>
        <LedgerDialog
          companyId={companyId}
          groups={groups}
          open={open}
          setOpen={setOpen}
          onDone={() => void load()}
        />
      </div>

      {loading ? (
        <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="mx-auto h-8 w-8" />}
          title="No ledgers"
          description="Create your first ledger."
        />
      ) : (
        <div className="space-y-4">
          {grouped.map(({ group, items }) => (
            <div key={group.id} className="rounded-lg border bg-card">
              <div className="flex items-center justify-between border-b px-4 py-2">
                <div>
                  <div className="text-sm font-semibold">{group.name}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {group.nature}
                  </div>
                </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ledger</TableHead>
                    <TableHead className="text-right">Opening</TableHead>
                    <TableHead className="text-right">Closing</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((l) => {
                    const c = closing(l);
                    return (
                      <TableRow key={l.id}>
                        <TableCell>
                          <div className="font-medium">{l.name}</div>
                          {l.bank_name && (
                            <div className="text-[10px] text-muted-foreground">
                              {l.bank_name} · {l.bank_account_no}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatINR(l.opening_balance)}{" "}
                          <span className="text-[10px] uppercase text-muted-foreground">
                            {l.opening_balance_type === "debit" ? "Dr" : "Cr"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {formatINR(Math.abs(c))}{" "}
                          <span className="text-[10px] uppercase text-muted-foreground">
                            {c >= 0 ? "Dr" : "Cr"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {!l.is_system && (
                            <Button variant="ghost" size="icon" onClick={() => void remove(l.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LedgerDialog({
  companyId,
  groups,
  open,
  setOpen,
  onDone,
}: {
  companyId: string;
  groups: LedgerGroup[];
  open: boolean;
  setOpen: (b: boolean) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState<string>("");
  const [opening, setOpening] = useState("0");
  const [opType, setOpType] = useState<"debit" | "credit">("debit");
  const [bankName, setBankName] = useState("");
  const [bankAcc, setBankAcc] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim() || !groupId) {
      toast.error("Name and group required");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("ledgers").insert({
      company_id: companyId,
      name: name.trim(),
      group_id: groupId,
      opening_balance: Number(opening) || 0,
      opening_balance_type: opType,
      bank_name: bankName || null,
      bank_account_no: bankAcc || null,
      ifsc: ifsc || null,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Ledger created");
    setName("");
    setOpening("0");
    setBankName("");
    setBankAcc("");
    setIfsc("");
    setOpen(false);
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" /> New Ledger
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Ledger</DialogTitle>
          <DialogDescription>Add an account under a group.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>Group</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger>
                <SelectValue placeholder="Select group" />
              </SelectTrigger>
              <SelectContent>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name} ({g.nature})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Opening Balance</Label>
              <Input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={opType} onValueChange={(v) => setOpType(v as "debit" | "credit")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="debit">Debit</SelectItem>
                  <SelectItem value="credit">Credit</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="rounded-md border bg-muted/30 p-3 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Bank details (optional)
            </div>
            <Input
              placeholder="Bank name"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="A/C No"
                value={bankAcc}
                onChange={(e) => setBankAcc(e.target.value)}
              />
              <Input
                placeholder="IFSC"
                value={ifsc}
                onChange={(e) => setIfsc(e.target.value.toUpperCase())}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- VOUCHERS TAB ---------------- */
function VouchersTab({ companyId }: { companyId: string }) {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [entries, setEntries] = useState<
    Record<string, (VoucherEntry & { ledger_name: string })[]>
  >({});
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [expand, setExpand] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [v, l] = await Promise.all([
      supabase
        .from("vouchers")
        .select("*")
        .eq("company_id", companyId)
        .order("voucher_date", { ascending: false })
        .limit(200),
      supabase
        .from("ledgers")
        .select(
          "id,name,group_id,opening_balance,opening_balance_type,is_system,customer_id,supplier_id,bank_account_no,bank_name,ifsc",
        )
        .eq("company_id", companyId)
        .order("name"),
    ]);
    setVouchers((v.data ?? []) as Voucher[]);
    setLedgers((l.data ?? []) as Ledger[]);
    setLoading(false);
  };
  useEffect(() => {
    void load();
  }, [companyId]);

  const loadEntries = async (vid: string) => {
    if (entries[vid]) {
      setExpand(expand === vid ? null : vid);
      return;
    }
    const { data } = await supabase
      .from("voucher_entries")
      .select("id,ledger_id,debit,credit,narration,ledgers(name)")
      .eq("voucher_id", vid)
      .order("line_no");
    const mapped = (
      (data ?? []) as {
        id: string;
        ledger_id: string;
        debit: number;
        credit: number;
        narration: string | null;
        ledgers: { name: string } | null;
      }[]
    ).map((e) => ({
      id: e.id,
      ledger_id: e.ledger_id,
      debit: e.debit,
      credit: e.credit,
      narration: e.narration,
      ledger_name: e.ledgers?.name ?? "?",
    }));
    setEntries({ ...entries, [vid]: mapped });
    setExpand(vid);
  };

  const cancel = async (id: string) => {
    if (!confirm("Cancel this voucher?")) return;
    const { error } = await supabase.from("vouchers").update({ status: "cancelled" }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Cancelled");
      void load();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <VoucherDialog
          companyId={companyId}
          ledgers={ledgers}
          open={open}
          setOpen={setOpen}
          onDone={() => void load()}
        />
      </div>
      {loading ? (
        <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : vouchers.length === 0 ? (
        <EmptyState
          icon={<FileText className="mx-auto h-8 w-8" />}
          title="No vouchers"
          description="Create journal, payment, receipt or contra vouchers."
        />
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Voucher No</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Narration</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {vouchers.map((v) => (
                <Fragment key={v.id}>
                  <TableRow className="cursor-pointer" onClick={() => void loadEntries(v.id)}>
                    <TableCell className="tabular-nums">{v.voucher_date}</TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {v.voucher_no}
                    </TableCell>
                    <TableCell>
                      <span className="rounded bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wider">
                        {v.voucher_type}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                      {v.narration ?? "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(v.total_amount)}
                    </TableCell>
                    <TableCell>
                      {v.voucher_type !== "sales" && v.voucher_type !== "purchase" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void cancel(v.id);
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                  {expand === v.id && entries[v.id] && (
                    <TableRow>
                      <TableCell colSpan={6} className="bg-muted/30">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Ledger</TableHead>
                              <TableHead className="text-right">Debit</TableHead>
                              <TableHead className="text-right">Credit</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {entries[v.id].map((e) => (
                              <TableRow key={e.id}>
                                <TableCell>{e.ledger_name}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {e.debit > 0 ? formatINR(e.debit) : ""}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {e.credit > 0 ? formatINR(e.credit) : ""}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

interface Line {
  ledger_id: string;
  debit: number;
  credit: number;
}

function VoucherDialog({
  companyId,
  ledgers,
  open,
  setOpen,
  onDone,
}: {
  companyId: string;
  ledgers: Ledger[];
  open: boolean;
  setOpen: (b: boolean) => void;
  onDone: () => void;
}) {
  const [type, setType] = useState<VType>("journal");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState<Line[]>([
    { ledger_id: "", debit: 0, credit: 0 },
    { ledger_id: "", debit: 0, credit: 0 },
  ]);
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => {
    const d = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const c = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    return { d, c };
  }, [lines]);

  const reset = () => {
    setType("journal");
    setDate(new Date().toISOString().slice(0, 10));
    setNarration("");
    setReference("");
    setLines([
      { ledger_id: "", debit: 0, credit: 0 },
      { ledger_id: "", debit: 0, credit: 0 },
    ]);
  };

  const save = async () => {
    if (Math.abs(totals.d - totals.c) > 0.01) {
      toast.error("Debit and Credit must be equal");
      return;
    }
    if (totals.d === 0) {
      toast.error("Enter at least one debit and one credit");
      return;
    }
    const validLines = lines.filter((l) => l.ledger_id && (l.debit > 0 || l.credit > 0));
    if (validLines.length < 2) {
      toast.error("At least 2 lines required");
      return;
    }
    setSaving(true);
    const { data: v, error } = await supabase
      .from("vouchers")
      .insert({
        company_id: companyId,
        voucher_type: type,
        voucher_date: date,
        narration: narration || null,
        reference: reference || null,
        total_amount: totals.d,
        status: "posted",
        voucher_no: "",
        voucher_no_seq: 0,
      })
      .select("id")
      .single();
    if (error || !v) {
      toast.error(error?.message ?? "Failed");
      setSaving(false);
      return;
    }
    const { error: eErr } = await supabase.from("voucher_entries").insert(
      validLines.map((l, idx) => ({
        voucher_id: v.id,
        ledger_id: l.ledger_id,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        line_no: idx + 1,
      })),
    );
    setSaving(false);
    if (eErr) {
      toast.error(eErr.message);
      return;
    }
    toast.success("Voucher posted");
    reset();
    setOpen(false);
    onDone();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" /> New Voucher
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Create Voucher</DialogTitle>
          <DialogDescription>Double-entry: total debit must equal total credit.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as VType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="journal">Journal</SelectItem>
                  <SelectItem value="payment">Payment</SelectItem>
                  <SelectItem value="receipt">Receipt</SelectItem>
                  <SelectItem value="contra">Contra</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label>Reference</Label>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Cheque/UTR"
              />
            </div>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ledger</TableHead>
                  <TableHead className="w-32 text-right">Debit</TableHead>
                  <TableHead className="w-32 text-right">Credit</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Select
                        value={l.ledger_id}
                        onValueChange={(v) => {
                          const n = [...lines];
                          n[i] = { ...n[i], ledger_id: v };
                          setLines(n);
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select ledger" />
                        </SelectTrigger>
                        <SelectContent>
                          {ledgers.map((lg) => (
                            <SelectItem key={lg.id} value={lg.id}>
                              {lg.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        className="text-right"
                        value={l.debit || ""}
                        onChange={(e) => {
                          const n = [...lines];
                          n[i] = { ...n[i], debit: Number(e.target.value) || 0, credit: 0 };
                          setLines(n);
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        className="text-right"
                        value={l.credit || ""}
                        onChange={(e) => {
                          const n = [...lines];
                          n[i] = { ...n[i], credit: Number(e.target.value) || 0, debit: 0 };
                          setLines(n);
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setLines(lines.filter((_, j) => j !== i))}
                        disabled={lines.length <= 2}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t px-3 py-2 text-sm">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLines([...lines, { ledger_id: "", debit: 0, credit: 0 }])}
              >
                <Plus className="mr-1 h-3 w-3" /> Add row
              </Button>
              <div className="flex gap-6 tabular-nums">
                <div>
                  Dr: <span className="font-semibold">{formatINR(totals.d)}</span>
                </div>
                <div>
                  Cr: <span className="font-semibold">{formatINR(totals.c)}</span>
                </div>
                <div
                  className={
                    Math.abs(totals.d - totals.c) > 0.01
                      ? "text-destructive font-semibold"
                      : "text-emerald-600 font-semibold"
                  }
                >
                  {Math.abs(totals.d - totals.c) > 0.01
                    ? `Diff ${formatINR(totals.d - totals.c)}`
                    : "Balanced"}
                </div>
              </div>
            </div>
          </div>
          <div>
            <Label>Narration</Label>
            <Textarea value={narration} onChange={(e) => setNarration(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Posting…" : "Post Voucher"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

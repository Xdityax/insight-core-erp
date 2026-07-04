import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Landmark, Plus, ArrowDownCircle, ArrowUpCircle, RefreshCw } from "lucide-react";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, NoCompany, EmptyState } from "@/components/page-header";

export const Route = createFileRoute("/_authenticated/banking")({
  head: () => ({ meta: [{ title: "Banking · SmartERP" }] }),
  component: BankingPage,
});

interface Ledger {
  id: string;
  name: string;
  group_id: string;
  bank_name: string | null;
  bank_account_no: string | null;
  ifsc: string | null;
  opening_balance: number;
  opening_balance_type: "debit" | "credit";
}
interface PartyLedger {
  id: string;
  name: string;
}
type Mode = "receipt" | "payment" | "contra";

function BankingPage() {
  const { currentCompany } = useAuth();
  if (!currentCompany) return <NoCompany />;
  return <Inner companyId={currentCompany.id} />;
}

function Inner({ companyId }: { companyId: string }) {
  const [accounts, setAccounts] = useState<Ledger[]>([]);
  const [parties, setParties] = useState<PartyLedger[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("receipt");
  const [active, setActive] = useState<Ledger | null>(null);

  const load = async () => {
    setLoading(true);
    const [gRes, lRes, eRes] = await Promise.all([
      supabase
        .from("ledger_groups")
        .select("id,name")
        .eq("company_id", companyId)
        .in("name", ["Bank Accounts", "Cash-in-Hand"]),
      supabase.from("ledgers").select("*").eq("company_id", companyId),
      supabase
        .from("voucher_entries")
        .select("ledger_id,debit,credit,vouchers!inner(company_id,status)")
        .eq("vouchers.company_id", companyId),
    ]);
    const bankGroupIds = new Set((gRes.data ?? []).map((g) => g.id));
    const all = (lRes.data ?? []) as Ledger[];
    setAccounts(all.filter((l) => bankGroupIds.has(l.group_id)));
    setParties(
      all.filter((l) => !bankGroupIds.has(l.group_id)).map((l) => ({ id: l.id, name: l.name })),
    );
    const bal: Record<string, number> = {};
    (
      (eRes.data ?? []) as {
        ledger_id: string;
        debit: number;
        credit: number;
        vouchers: { status: string };
      }[]
    ).forEach((r) => {
      if (r.vouchers?.status === "cancelled") return;
      bal[r.ledger_id] = (bal[r.ledger_id] ?? 0) + (Number(r.debit) || 0) - (Number(r.credit) || 0);
    });
    all.forEach((l) => {
      const op =
        l.opening_balance_type === "debit" ? Number(l.opening_balance) : -Number(l.opening_balance);
      bal[l.id] = op + (bal[l.id] ?? 0);
    });
    setBalances(bal);
    setLoading(false);
  };
  useEffect(() => {
    void load();
  }, [companyId]);

  const openDialog = (acc: Ledger, m: Mode) => {
    setActive(acc);
    setMode(m);
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Banking"
        subtitle="Bank & cash accounts with receipts, payments and contra transfers"
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        }
      />
      {loading ? (
        <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<Landmark className="mx-auto h-8 w-8" />}
          title="No bank or cash accounts"
          description="Add ledgers under Bank Accounts or Cash-in-Hand groups in Accounting."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => (
            <div key={a.id} className="rounded-lg border bg-card p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm font-semibold">{a.name}</div>
                  {a.bank_name && (
                    <div className="text-[10px] text-muted-foreground">
                      {a.bank_name} · {a.bank_account_no} · {a.ifsc}
                    </div>
                  )}
                </div>
                <Landmark className="h-5 w-5 text-primary/60" />
              </div>
              <div className="mt-3 tabular-nums text-2xl font-bold">
                {formatINR(Math.abs(balances[a.id] ?? 0))}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {(balances[a.id] ?? 0) >= 0 ? "Balance (Dr)" : "Overdrawn (Cr)"}
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => openDialog(a, "receipt")}
                >
                  <ArrowDownCircle className="mr-1 h-4 w-4 text-emerald-600" /> Receipt
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => openDialog(a, "payment")}
                >
                  <ArrowUpCircle className="mr-1 h-4 w-4 text-red-600" /> Payment
                </Button>
                <Button size="sm" variant="outline" onClick={() => openDialog(a, "contra")}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Statement companyId={companyId} accounts={accounts} />

      {active && (
        <QuickVoucherDialog
          companyId={companyId}
          account={active}
          mode={mode}
          parties={parties}
          accounts={accounts}
          open={open}
          setOpen={setOpen}
          onDone={() => void load()}
        />
      )}
    </div>
  );
}

function QuickVoucherDialog({
  companyId,
  account,
  mode,
  parties,
  accounts,
  open,
  setOpen,
  onDone,
}: {
  companyId: string;
  account: Ledger;
  mode: Mode;
  parties: PartyLedger[];
  accounts: Ledger[];
  open: boolean;
  setOpen: (b: boolean) => void;
  onDone: () => void;
}) {
  const [partyId, setPartyId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [narration, setNarration] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPartyId("");
    setAmount("");
    setReference("");
    setNarration("");
  }, [account, mode]);

  const partyList = mode === "contra" ? accounts.filter((a) => a.id !== account.id) : parties;
  const title =
    mode === "receipt" ? "Receipt" : mode === "payment" ? "Payment" : "Contra (Transfer)";

  const save = async () => {
    const amt = Number(amount);
    if (!partyId || !amt || amt <= 0) {
      toast.error("Select party and enter amount");
      return;
    }
    setSaving(true);
    const { data: v, error } = await supabase
      .from("vouchers")
      .insert({
        company_id: companyId,
        voucher_type: mode,
        voucher_date: date,
        narration: narration || null,
        reference: reference || null,
        total_amount: amt,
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
    // Receipt: Bank DR, Party CR. Payment: Party DR, Bank CR. Contra: dest DR, src CR.
    const entries =
      mode === "receipt"
        ? [
            { ledger_id: account.id, debit: amt, credit: 0 },
            { ledger_id: partyId, debit: 0, credit: amt },
          ]
        : mode === "payment"
          ? [
              { ledger_id: partyId, debit: amt, credit: 0 },
              { ledger_id: account.id, debit: 0, credit: amt },
            ]
          : [
              { ledger_id: partyId, debit: amt, credit: 0 },
              { ledger_id: account.id, debit: 0, credit: amt },
            ];
    const { error: eErr } = await supabase
      .from("voucher_entries")
      .insert(entries.map((e, idx) => ({ voucher_id: v.id, ...e, line_no: idx + 1 })));
    setSaving(false);
    if (eErr) {
      toast.error(eErr.message);
      return;
    }
    toast.success(`${title} posted`);
    setOpen(false);
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {title} · {account.name}
          </DialogTitle>
          <DialogDescription>
            {mode === "receipt" && "Money received into this account."}
            {mode === "payment" && "Money paid from this account."}
            {mode === "contra" && "Transfer between bank/cash accounts."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{mode === "contra" ? "Destination account" : "Party / Ledger"}</Label>
            <Select value={partyId} onValueChange={setPartyId}>
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                {partyList.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Amount</Label>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Reference</Label>
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Cheque/UTR/Txn ID"
            />
          </div>
          <div>
            <Label>Narration</Label>
            <Textarea rows={2} value={narration} onChange={(e) => setNarration(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Posting…" : `Post ${title}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Statement({ companyId, accounts }: { companyId: string; accounts: Ledger[] }) {
  const [selected, setSelected] = useState<string>("");
  const [rows, setRows] = useState<
    {
      id: string;
      date: string;
      voucher_no: string;
      type: string;
      debit: number;
      credit: number;
      narration: string | null;
    }[]
  >([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (accounts[0] && !selected) setSelected(accounts[0].id);
  }, [accounts, selected]);

  useEffect(() => {
    if (!selected) return;
    setLoading(true);
    void supabase
      .from("voucher_entries")
      .select(
        "id,debit,credit,vouchers!inner(id,voucher_no,voucher_type,voucher_date,narration,status,company_id)",
      )
      .eq("ledger_id", selected)
      .eq("vouchers.company_id", companyId)
      .neq("vouchers.status", "cancelled")
      .order("voucher_date", { foreignTable: "vouchers", ascending: false })
      .limit(100)
      .then(({ data }) => {
        const mapped = (
          (data ?? []) as {
            id: string;
            debit: number;
            credit: number;
            vouchers: {
              voucher_no: string;
              voucher_type: string;
              voucher_date: string;
              narration: string | null;
            };
          }[]
        ).map((r) => ({
          id: r.id,
          date: r.vouchers.voucher_date,
          voucher_no: r.vouchers.voucher_no,
          type: r.vouchers.voucher_type,
          debit: r.debit,
          credit: r.credit,
          narration: r.vouchers.narration,
        }));
        setRows(mapped);
        setLoading(false);
      });
  }, [selected, companyId]);

  const totals = useMemo(() => {
    return rows.reduce((s, r) => ({ d: s.d + r.debit, c: s.c + r.credit }), { d: 0, c: 0 });
  }, [rows]);

  if (accounts.length === 0) return null;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Statement</h2>
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Voucher</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Narration</TableHead>
              <TableHead className="text-right">Debit</TableHead>
              <TableHead className="text-right">Credit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  No transactions yet
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="tabular-nums">{r.date}</TableCell>
                  <TableCell className="font-mono text-xs">{r.voucher_no}</TableCell>
                  <TableCell className="text-xs uppercase">{r.type}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {r.narration ?? "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.debit > 0 ? formatINR(r.debit) : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.credit > 0 ? formatINR(r.credit) : ""}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          {rows.length > 0 && (
            <tfoot>
              <TableRow className="bg-muted/30 font-semibold">
                <TableCell colSpan={4}>Totals</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(totals.d)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(totals.c)}</TableCell>
              </TableRow>
            </tfoot>
          )}
        </Table>
      </div>
    </div>
  );
}

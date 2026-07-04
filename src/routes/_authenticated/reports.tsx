import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { FileBarChart2, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatINR } from "@/lib/india";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, NoCompany } from "@/components/page-header";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports · SmartERP" }] }),
  component: ReportsPage,
});

type Nature = "assets" | "liabilities" | "income" | "expense" | "equity";
interface LedgerRow {
  id: string;
  name: string;
  group_id: string;
  opening_balance: number;
  opening_balance_type: "debit" | "credit";
  group_name: string;
  group_nature: Nature;
}
interface EntryRow {
  ledger_id: string;
  debit: number;
  credit: number;
  status: string;
  date: string;
}

function ReportsPage() {
  const { currentCompany } = useAuth();
  const today = new Date();
  const fyStart =
    currentCompany?.financial_year_start?.slice(0, 10) ?? `${today.getFullYear()}-04-01`;
  const [from, setFrom] = useState(fyStart);
  const [to, setTo] = useState(today.toISOString().slice(0, 10));

  if (!currentCompany) return <NoCompany />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle={`${currentCompany.name} · Financials & GST`}
        actions={
          <div className="flex items-end gap-2">
            <div>
              <Label className="text-[10px]">From</Label>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="h-8 w-36"
              />
            </div>
            <div>
              <Label className="text-[10px]">To</Label>
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="h-8 w-36"
              />
            </div>
          </div>
        }
      />
      <Tabs defaultValue="trial">
        <TabsList>
          <TabsTrigger value="trial">Trial Balance</TabsTrigger>
          <TabsTrigger value="pl">P&amp;L</TabsTrigger>
          <TabsTrigger value="bs">Balance Sheet</TabsTrigger>
          <TabsTrigger value="gstr1">GSTR-1</TabsTrigger>
          <TabsTrigger value="gstr3b">GSTR-3B</TabsTrigger>
        </TabsList>
        <TabsContent value="trial" className="mt-4">
          <FinancialReport companyId={currentCompany.id} from={from} to={to} kind="trial" />
        </TabsContent>
        <TabsContent value="pl" className="mt-4">
          <FinancialReport companyId={currentCompany.id} from={from} to={to} kind="pl" />
        </TabsContent>
        <TabsContent value="bs" className="mt-4">
          <FinancialReport companyId={currentCompany.id} from={from} to={to} kind="bs" />
        </TabsContent>
        <TabsContent value="gstr1" className="mt-4">
          <Gstr1 companyId={currentCompany.id} from={from} to={to} />
        </TabsContent>
        <TabsContent value="gstr3b" className="mt-4">
          <Gstr3b companyId={currentCompany.id} from={from} to={to} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function useLedgersAndEntries(companyId: string, from: string, to: string) {
  const [ledgers, setLedgers] = useState<LedgerRow[]>([]);
  const [entries, setEntries] = useState<EntryRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    void Promise.all([
      supabase
        .from("ledgers")
        .select("id,name,group_id,opening_balance,opening_balance_type,ledger_groups(name,nature)")
        .eq("company_id", companyId),
      supabase
        .from("voucher_entries")
        .select("ledger_id,debit,credit,vouchers!inner(status,voucher_date,company_id)")
        .eq("vouchers.company_id", companyId)
        .neq("vouchers.status", "cancelled")
        .gte("vouchers.voucher_date", from)
        .lte("vouchers.voucher_date", to),
    ]).then(([lRes, eRes]) => {
      const ls = (
        (lRes.data ?? []) as {
          id: string;
          name: string;
          group_id: string;
          opening_balance: number;
          opening_balance_type: "debit" | "credit";
          ledger_groups: { name: string; nature: Nature } | null;
        }[]
      ).map((l) => ({
        id: l.id,
        name: l.name,
        group_id: l.group_id,
        opening_balance: Number(l.opening_balance) || 0,
        opening_balance_type: l.opening_balance_type,
        group_name: l.ledger_groups?.name ?? "—",
        group_nature: l.ledger_groups?.nature ?? "assets",
      }));
      setLedgers(ls);
      const es = (
        (eRes.data ?? []) as {
          ledger_id: string;
          debit: number;
          credit: number;
          vouchers: { status: string; voucher_date: string };
        }[]
      ).map((e) => ({
        ledger_id: e.ledger_id,
        debit: Number(e.debit) || 0,
        credit: Number(e.credit) || 0,
        status: e.vouchers.status,
        date: e.vouchers.voucher_date,
      }));
      setEntries(es);
      setLoading(false);
    });
  }, [companyId, from, to]);
  return { ledgers, entries, loading };
}

function FinancialReport({
  companyId,
  from,
  to,
  kind,
}: {
  companyId: string;
  from: string;
  to: string;
  kind: "trial" | "pl" | "bs";
}) {
  const { ledgers, entries, loading } = useLedgersAndEntries(companyId, from, to);

  const rows = useMemo(() => {
    const sums: Record<string, { d: number; c: number }> = {};
    entries.forEach((e) => {
      const s = sums[e.ledger_id] ?? { d: 0, c: 0 };
      s.d += e.debit;
      s.c += e.credit;
      sums[e.ledger_id] = s;
    });
    return ledgers.map((l) => {
      const op = l.opening_balance_type === "debit" ? l.opening_balance : -l.opening_balance;
      const s = sums[l.id] ?? { d: 0, c: 0 };
      const closing = op + s.d - s.c; // +ve Dr, -ve Cr
      return { ...l, debit: s.d, credit: s.c, closing };
    });
  }, [ledgers, entries]);

  const downloadCsv = () => {
    const header = ["Ledger", "Group", "Nature", "Debit", "Credit", "Closing"];
    const lines = [header.join(",")];
    rows.forEach((r) =>
      lines.push(
        [
          r.name,
          r.group_name,
          r.group_nature,
          r.debit.toFixed(2),
          r.credit.toFixed(2),
          r.closing.toFixed(2),
        ]
          .map((v) => `"${v}"`)
          .join(","),
      ),
    );
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kind}-${from}-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading)
    return (
      <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
        Loading…
      </div>
    );

  if (kind === "trial") {
    const totDr = rows.reduce((s, r) => s + Math.max(r.closing, 0), 0);
    const totCr = rows.reduce((s, r) => s + Math.max(-r.closing, 0), 0);
    return (
      <div className="space-y-3">
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={downloadCsv}>
            <Download className="mr-2 h-4 w-4" /> CSV
          </Button>
        </div>
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ledger</TableHead>
                <TableHead>Group</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows
                .filter((r) => Math.abs(r.closing) > 0.005)
                .sort(
                  (a, b) =>
                    a.group_name.localeCompare(b.group_name) || a.name.localeCompare(b.name),
                )
                .map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.group_name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.closing > 0 ? formatINR(r.closing) : ""}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.closing < 0 ? formatINR(-r.closing) : ""}
                    </TableCell>
                  </TableRow>
                ))}
              <TableRow className="bg-muted/30 font-bold">
                <TableCell colSpan={2}>Total</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(totDr)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(totCr)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  if (kind === "pl") {
    const income = rows.filter((r) => r.group_nature === "income");
    const expense = rows.filter((r) => r.group_nature === "expense");
    const totInc = income.reduce((s, r) => s + -r.closing, 0); // income is Cr
    const totExp = expense.reduce((s, r) => s + r.closing, 0);
    const profit = totInc - totExp;
    return (
      <div className="space-y-3">
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={downloadCsv}>
            <Download className="mr-2 h-4 w-4" /> CSV
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Section
            title="Expenses"
            items={expense.map((r) => ({ name: r.name, value: r.closing }))}
            total={totExp}
          />
          <Section
            title="Income"
            items={income.map((r) => ({ name: r.name, value: -r.closing }))}
            total={totInc}
          />
        </div>
        <div
          className={`rounded-lg border p-4 text-center text-lg font-bold ${profit >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
        >
          {profit >= 0 ? "Net Profit" : "Net Loss"}: {formatINR(Math.abs(profit))}
        </div>
      </div>
    );
  }

  // bs
  const assets = rows.filter((r) => r.group_nature === "assets");
  const liab = rows.filter((r) => r.group_nature === "liabilities");
  const eq = rows.filter((r) => r.group_nature === "equity");
  const totAssets = assets.reduce((s, r) => s + r.closing, 0);
  const totLiab = liab.reduce((s, r) => s + -r.closing, 0);
  const totEq = eq.reduce((s, r) => s + -r.closing, 0);
  const income = rows
    .filter((r) => r.group_nature === "income")
    .reduce((s, r) => s + -r.closing, 0);
  const expense = rows
    .filter((r) => r.group_nature === "expense")
    .reduce((s, r) => s + r.closing, 0);
  const profit = income - expense;
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={downloadCsv}>
          <Download className="mr-2 h-4 w-4" /> CSV
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Section
          title="Liabilities + Equity"
          items={[
            ...liab.map((r) => ({ name: r.name, value: -r.closing })),
            ...eq.map((r) => ({ name: r.name, value: -r.closing })),
            { name: profit >= 0 ? "Current Period Profit" : "Current Period Loss", value: profit },
          ]}
          total={totLiab + totEq + profit}
        />
        <Section
          title="Assets"
          items={assets.map((r) => ({ name: r.name, value: r.closing }))}
          total={totAssets}
        />
      </div>
    </div>
  );
}

function Section({
  title,
  items,
  total,
}: {
  title: string;
  items: { name: string; value: number }[];
  total: number;
}) {
  return (
    <div className="rounded-lg border bg-card">
      <div className="border-b px-4 py-2 text-sm font-semibold">{title}</div>
      <Table>
        <TableBody>
          {items
            .filter((i) => Math.abs(i.value) > 0.005)
            .map((i, idx) => (
              <TableRow key={idx}>
                <TableCell>{i.name}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(i.value)}</TableCell>
              </TableRow>
            ))}
          <TableRow className="bg-muted/30 font-bold">
            <TableCell>Total</TableCell>
            <TableCell className="text-right tabular-nums">{formatINR(total)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

/* --------- GSTR-1 (Outward supplies) --------- */
function Gstr1({ companyId, from, to }: { companyId: string; from: string; to: string }) {
  const [rows, setRows] = useState<
    {
      invoice_no: string;
      invoice_date: string;
      customer: string;
      gstin: string | null;
      pos: string | null;
      taxable: number;
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    void supabase
      .from("sales_invoices")
      .select(
        "invoice_no,invoice_date,subtotal,discount_total,cgst_total,sgst_total,igst_total,total,place_of_supply,status,customers(name,gst_number)",
      )
      .eq("company_id", companyId)
      .eq("status", "posted")
      .gte("invoice_date", from)
      .lte("invoice_date", to)
      .order("invoice_date")
      .then(({ data }) => {
        setRows(
          (
            (data ?? []) as {
              invoice_no: string;
              invoice_date: string;
              subtotal: number;
              discount_total: number;
              cgst_total: number;
              sgst_total: number;
              igst_total: number;
              total: number;
              place_of_supply: string | null;
              customers: { name: string; gst_number: string | null } | null;
            }[]
          ).map((r) => ({
            invoice_no: r.invoice_no,
            invoice_date: r.invoice_date,
            customer: r.customers?.name ?? "—",
            gstin: r.customers?.gst_number ?? null,
            pos: r.place_of_supply,
            taxable: Number(r.subtotal) - Number(r.discount_total),
            cgst: Number(r.cgst_total),
            sgst: Number(r.sgst_total),
            igst: Number(r.igst_total),
            total: Number(r.total),
          })),
        );
        setLoading(false);
      });
  }, [companyId, from, to]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (s, r) => ({
          taxable: s.taxable + r.taxable,
          cgst: s.cgst + r.cgst,
          sgst: s.sgst + r.sgst,
          igst: s.igst + r.igst,
          total: s.total + r.total,
        }),
        { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 },
      ),
    [rows],
  );

  if (loading)
    return (
      <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Invoice</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>GSTIN</TableHead>
            <TableHead>POS</TableHead>
            <TableHead className="text-right">Taxable</TableHead>
            <TableHead className="text-right">CGST</TableHead>
            <TableHead className="text-right">SGST</TableHead>
            <TableHead className="text-right">IGST</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center text-muted-foreground">
                No invoices in period
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={r.invoice_no}>
                <TableCell className="tabular-nums">{r.invoice_date}</TableCell>
                <TableCell className="font-mono text-xs">{r.invoice_no}</TableCell>
                <TableCell>{r.customer}</TableCell>
                <TableCell className="font-mono text-[10px]">{r.gstin ?? "—"}</TableCell>
                <TableCell>{r.pos ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(r.taxable)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(r.cgst)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(r.sgst)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(r.igst)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(r.total)}</TableCell>
              </TableRow>
            ))
          )}
          {rows.length > 0 && (
            <TableRow className="bg-muted/30 font-bold">
              <TableCell colSpan={5}>Total</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(totals.taxable)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(totals.cgst)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(totals.sgst)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(totals.igst)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatINR(totals.total)}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/* --------- GSTR-3B summary --------- */
function Gstr3b({ companyId, from, to }: { companyId: string; from: string; to: string }) {
  const [out, setOut] = useState({ taxable: 0, cgst: 0, sgst: 0, igst: 0 });
  const [inp, setInp] = useState({ taxable: 0, cgst: 0, sgst: 0, igst: 0 });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    void Promise.all([
      supabase
        .from("sales_invoices")
        .select("subtotal,discount_total,cgst_total,sgst_total,igst_total")
        .eq("company_id", companyId)
        .eq("status", "posted")
        .gte("invoice_date", from)
        .lte("invoice_date", to),
      supabase
        .from("purchase_bills")
        .select("subtotal,discount_total,cgst_total,sgst_total,igst_total")
        .eq("company_id", companyId)
        .eq("status", "posted")
        .gte("bill_date", from)
        .lte("bill_date", to),
    ]).then(([s, p]) => {
      const sums = (
        arr: {
          subtotal: number;
          discount_total: number;
          cgst_total: number;
          sgst_total: number;
          igst_total: number;
        }[],
      ) =>
        arr.reduce(
          (a, r) => ({
            taxable: a.taxable + Number(r.subtotal) - Number(r.discount_total),
            cgst: a.cgst + Number(r.cgst_total),
            sgst: a.sgst + Number(r.sgst_total),
            igst: a.igst + Number(r.igst_total),
          }),
          { taxable: 0, cgst: 0, sgst: 0, igst: 0 },
        );
      setOut(
        sums(
          (s.data ?? []) as {
            subtotal: number;
            discount_total: number;
            cgst_total: number;
            sgst_total: number;
            igst_total: number;
          }[],
        ),
      );
      setInp(
        sums(
          (p.data ?? []) as {
            subtotal: number;
            discount_total: number;
            cgst_total: number;
            sgst_total: number;
            igst_total: number;
          }[],
        ),
      );
      setLoading(false);
    });
  }, [companyId, from, to]);

  if (loading)
    return (
      <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  const netCgst = out.cgst - inp.cgst,
    netSgst = out.sgst - inp.sgst,
    netIgst = out.igst - inp.igst;
  const Card = ({
    title,
    x,
  }: {
    title: string;
    x: { taxable: number; cgst: number; sgst: number; igst: number };
  }) => (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div className="mt-3 space-y-1 text-sm">
        <Row label="Taxable Value" value={x.taxable} />
        <Row label="CGST" value={x.cgst} />
        <Row label="SGST" value={x.sgst} />
        <Row label="IGST" value={x.igst} />
        <Row label="Total Tax" value={x.cgst + x.sgst + x.igst} bold />
      </div>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="3.1 Outward Supplies" x={out} />
        <Card title="4. ITC (Input Tax Credit)" x={inp} />
      </div>
      <div className="rounded-lg border bg-card p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Net GST Payable
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <NetTile label="CGST" v={netCgst} />
          <NetTile label="SGST" v={netSgst} />
          <NetTile label="IGST" v={netIgst} />
        </div>
        <div className="mt-3 text-right text-lg font-bold tabular-nums">
          Total: {formatINR(Math.max(netCgst, 0) + Math.max(netSgst, 0) + Math.max(netIgst, 0))}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "border-t pt-1 font-bold" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{formatINR(value)}</span>
    </div>
  );
}
function NetTile({ label, v }: { label: string; v: number }) {
  return (
    <div
      className={`rounded border p-3 text-center ${v > 0 ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50"}`}
    >
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label} {v > 0 ? "Payable" : "Credit"}
      </div>
      <div className="mt-1 text-lg font-bold tabular-nums">{formatINR(Math.abs(v))}</div>
    </div>
  );
}

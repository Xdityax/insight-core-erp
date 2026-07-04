import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { demoSeedSuccessToast, seedDemoData } from "@/lib/demo-seed";
import {
  ArrowUpRight,
  Boxes,
  IndianRupee,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Wallet,
  AlertCircle,
  Building2,
  UserPlus,
  Sparkles,
  Loader2,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard · SmartERP" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { currentCompany, companies, profile } = useAuth();
  const [seeding, setSeeding] = useState(false);

  const runFullDemoSeed = async () => {
    if (!currentCompany) return;
    setSeeding(true);
    try {
      const result = await seedDemoData(currentCompany.id);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      demoSeedSuccessToast(result.summary);
    } finally {
      setSeeding(false);
    }
  };

  if (companies.length === 0) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-dashed border-border bg-card p-10 text-center">
        <Building2 className="mx-auto h-10 w-10 text-primary" />
        <h2 className="mt-4 text-xl font-bold text-foreground">
          Welcome, {profile?.full_name ?? "there"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Create your first company to start invoicing, tracking inventory, and keeping books.
        </p>
        <Button asChild className="mt-6">
          <Link to="/companies">Create your first company</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{currentCompany?.name}</h1>
          <p className="text-sm text-muted-foreground">
            Dashboard · live data will populate as you record transactions.
          </p>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Revenue (MTD)" value="₹0" icon={IndianRupee} trend="—" />
        <Stat label="Sales (MTD)" value="0" icon={Receipt} trend="—" />
        <Stat label="Purchases (MTD)" value="0" icon={ShoppingCart} trend="—" />
        <Stat label="Profit (MTD)" value="₹0" icon={TrendingUp} trend="—" />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Inventory Value" value="₹0" icon={Boxes} trend="—" />
        <Stat label="Receivables" value="₹0" icon={Wallet} trend="—" />
        <Stat label="Payables" value="₹0" icon={Wallet} trend="—" />
        <Stat label="Cash & Bank" value="₹0" icon={Wallet} trend="—" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel title="Sales trend" subtitle="Last 12 months">
          <EmptyChart />
        </Panel>
        <Panel title="Cash flow" subtitle="Inflow vs outflow">
          <EmptyChart />
        </Panel>
      </section>

      <div className="rounded-lg border border-warning/30 bg-warning/10 p-4">
        <div className="flex gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 text-warning-foreground" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">Demo data</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Seed a single connected flow that touches every module: customer, supplier, products,
              a posted sales invoice, a posted purchase bill, and a receipt + payment voucher.
              Re-running is safe — existing records are kept.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="default"
              size="sm"
              onClick={() => void runFullDemoSeed()}
              disabled={seeding}
            >
              {seeding ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="mr-1 h-3 w-3" />
              )}
              {seeding ? "Seeding…" : "Seed full demo"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => currentCompany && createDemoCustomer(currentCompany.id)}
            >
              <UserPlus className="mr-1 h-3 w-3" />
              Demo customer
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/companies">
                Manage <ArrowUpRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

async function createDemoCustomer(companyId: string) {
  const { data: existing, error: lookupError } = await supabase
    .from("customers")
    .select("id")
    .eq("company_id", companyId)
    .eq("name", "Demo Customer")
    .maybeSingle();

  if (lookupError) {
    toast.error(lookupError.message);
    return;
  }

  if (existing) {
    toast.info("Demo customer already exists");
    return;
  }

  const { error } = await supabase.from("customers").insert({
    company_id: companyId,
    name: "Demo Customer",
    email: "demo.customer@example.com",
    phone: "9876543210",
    billing_address: "Demo Market Road, Mumbai",
    state: "Maharashtra",
    state_code: "27",
    credit_limit: 50000,
    opening_balance: 1000,
    notes: "Single dummy customer added for testing.",
  });

  if (error) {
    toast.error(error.message);
    return;
  }

  toast.success("Demo customer added");
}

function Stat({
  label,
  value,
  icon: Icon,
  trend,
}: {
  label: string;
  value: string;
  icon: typeof IndianRupee;
  trend: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="mt-2 tabular text-2xl font-bold text-foreground">{value}</div>
      <div className="mt-1 text-[11px] tabular text-muted-foreground">{trend} vs last period</div>
    </div>
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-48 items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
      No data yet — record sales to populate.
    </div>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { BookOpen, Boxes, FileText, Landmark, Receipt, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SmartERP — Cloud ERP for Indian businesses" },
      {
        name: "description",
        content:
          "TallyPrime-inspired ERP: billing, inventory, GST, accounting and multi-company management.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && session) void navigate({ to: "/dashboard" });
  }, [loading, session, navigate]);

  return (
    <div className="min-h-screen bg-background">
      <div className="tally-strip" />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground font-bold">
              S
            </div>
            <span className="text-lg font-bold tracking-tight text-foreground">SmartERP</span>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="ghost">
              <Link to="/auth">Sign in</Link>
            </Button>
            <Button asChild>
              <Link to="/auth" search={{ mode: "signup" }}>
                Get started
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <section className="text-center">
          <span className="inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
            TallyPrime-inspired · GST-ready
          </span>
          <h1 className="mt-4 text-5xl font-bold tracking-tight text-foreground md:text-6xl">
            One workspace for billing,
            <br />
            inventory & accounting
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">
            Run up to 5 companies, manage GST invoices, track stock, and close your books — all from
            a fast, keyboard-friendly interface built for Indian SMBs.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/auth" search={{ mode: "signup" }}>
                Start free
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        </section>

        <section className="mt-20 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Receipt,
              title: "GST Billing",
              desc: "Tax invoices, e-way bills, CGST/SGST/IGST auto-split.",
            },
            {
              icon: Boxes,
              title: "Inventory",
              desc: "Stock in/out, transfers, batch & expiry, low-stock alerts.",
            },
            {
              icon: BookOpen,
              title: "Double-entry",
              desc: "Vouchers, ledgers, day book, trial balance.",
            },
            {
              icon: Landmark,
              title: "Banking",
              desc: "Accounts, deposits, transfers, reconciliation.",
            },
            {
              icon: FileText,
              title: "Reports",
              desc: "P&L, Balance Sheet, GSTR-1, GSTR-3B, exports.",
            },
            {
              icon: ShieldCheck,
              title: "Multi-company",
              desc: "Up to 5 companies, role-based access, audit logs.",
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-lg border border-border bg-card p-5">
              <Icon className="h-6 w-6 text-primary" />
              <h3 className="mt-3 font-semibold text-foreground">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-6 py-6 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} SmartERP
        </div>
      </footer>
    </div>
  );
}

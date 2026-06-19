import { type ReactNode } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Building2,
  Users,
  Truck,
  Boxes,
  Receipt,
  ShoppingCart,
  BookOpen,
  Landmark,
  FileBarChart2,
  ChevronDown,
  LogOut,
  Plus,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const NAV: { to: string; label: string; icon: typeof LayoutDashboard; phase?: number }[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/companies", label: "Companies", icon: Building2 },
  { to: "/customers", label: "Customers", icon: Users, phase: 2 },
  { to: "/suppliers", label: "Suppliers", icon: Truck, phase: 2 },
  { to: "/inventory", label: "Inventory", icon: Boxes, phase: 2 },
  { to: "/sales", label: "Sales", icon: Receipt, phase: 3 },
  { to: "/purchases", label: "Purchases", icon: ShoppingCart, phase: 3 },
  { to: "/accounting", label: "Accounting", icon: BookOpen, phase: 4 },
  { to: "/banking", label: "Banking", icon: Landmark, phase: 4 },
  { to: "/reports", label: "Reports", icon: FileBarChart2, phase: 4 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground text-sm font-bold">
            S
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-bold tracking-tight">SmartERP</span>
            <span className="text-[10px] uppercase tracking-wider text-sidebar-foreground/60">
              v1.0 · TallyPrime
            </span>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {NAV.map((item) => {
            const active =
              pathname === item.to || (item.to !== "/dashboard" && pathname.startsWith(item.to));
            const baseCls =
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors";
            const stateCls = active
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground";

            if (item.phase !== undefined) {
              return (
                <div
                  key={item.to}
                  className={`${baseCls} ${stateCls} cursor-not-allowed opacity-50`}
                  title={`Coming in Phase ${item.phase}`}
                >
                  <item.icon className="h-4 w-4" />
                  <span className="flex-1">{item.label}</span>
                  <span className="rounded bg-sidebar-accent/50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider">
                    P{item.phase}
                  </span>
                </div>
              );
            }
            return (
              <Link key={item.to} to={item.to} className={`${baseCls} ${stateCls}`}>
                <item.icon className="h-4 w-4" />
                <span className="flex-1">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3 text-[10px] uppercase tracking-wider text-sidebar-foreground/50">
          Phase 1 · Foundation
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

function TopBar() {
  const { profile, companies, currentCompany, setCurrentCompany, signOut, roles } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-card px-6">
      <div className="flex items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <span className="font-semibold">
                {currentCompany?.name ?? "No company"}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
              Switch company · {companies.length}/5
            </DropdownMenuLabel>
            {companies.length === 0 && (
              <div className="px-2 py-2 text-xs text-muted-foreground">
                No companies yet.
              </div>
            )}
            {companies.map((c) => (
              <DropdownMenuItem
                key={c.id}
                onClick={() => void setCurrentCompany(c.id)}
                className={c.id === currentCompany?.id ? "bg-accent/40" : ""}
              >
                <div className="flex flex-col">
                  <span className="font-medium">{c.name}</span>
                  {c.gst_number && (
                    <span className="tabular text-[10px] text-muted-foreground">
                      {c.gst_number}
                    </span>
                  )}
                </div>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void navigate({ to: "/companies" })}>
              <Plus className="mr-2 h-4 w-4" /> Manage companies
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="hidden text-xs text-muted-foreground md:block">
          FY {currentCompany?.financial_year_start?.slice(0, 4) ?? "—"} · {currentCompany?.currency ?? "INR"}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {(profile?.full_name ?? profile?.email ?? "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="hidden flex-col text-left leading-tight md:flex">
                <span className="text-xs font-medium">{profile?.full_name ?? profile?.email}</span>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {roles[0]?.replace("_", " ") ?? "member"}
                </span>
              </div>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>{profile?.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={async () => {
                await signOut();
                void navigate({ to: "/auth" });
              }}
            >
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

import { type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, NoCompany } from "@/components/page-header";
import { useAuth } from "@/lib/auth";

export interface ModuleAction {
  label: string;
  icon: LucideIcon;
}

export interface ModuleSection {
  title: string;
  description: string;
  items: string[];
}

export interface ModuleMetric {
  label: string;
  value: string;
}

export interface ModuleWorkbenchConfig {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  actions: ModuleAction[];
  sections: ModuleSection[];
  metrics?: ModuleMetric[];
  registerTitle?: string;
  registerRows?: string[][];
}

export function ModuleWorkbench({ config }: { config: ModuleWorkbenchConfig }) {
  const { currentCompany } = useAuth();
  const Icon = config.icon;

  if (!currentCompany) return <NoCompany />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={config.title}
        subtitle={`${currentCompany.name} · ${config.subtitle}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {config.actions.slice(0, 2).map((action) => (
              <Button key={action.label} size="sm" variant={action.label.includes("New") ? "default" : "outline"}>
                <action.icon className="mr-1 h-4 w-4" />
                {action.label}
              </Button>
            ))}
          </div>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(config.metrics ?? defaultMetrics).map((metric) => (
          <div key={metric.label} className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {metric.label}
              </span>
              <Icon className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-2 tabular text-2xl font-bold">{metric.value}</div>
          </div>
        ))}
      </section>

      <Tabs defaultValue="operations">
        <TabsList>
          <TabsTrigger value="operations">Operations</TabsTrigger>
          <TabsTrigger value="register">Register</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="operations" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            {config.sections.map((section) => (
              <div key={section.title} className="rounded-lg border border-border bg-card p-4">
                <h3 className="text-sm font-semibold">{section.title}</h3>
                <p className="mt-1 min-h-8 text-xs text-muted-foreground">{section.description}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {section.items.map((item) => (
                    <Badge key={item} variant="secondary" className="rounded-md">
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="register" className="mt-4">
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">{config.registerTitle ?? "Module register"}</h3>
                <p className="text-xs text-muted-foreground">Latest records and operational status.</p>
              </div>
              <Input className="h-8 w-56" placeholder="Search..." />
            </div>
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Record</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(config.registerRows ?? defaultRows).map((row) => (
                  <tr key={row.join("-")}>
                    <td className="px-4 py-3 font-medium">{row[0]}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{row[1]}</td>
                    <td className="px-4 py-3 text-xs">{row[2]}</td>
                    <td className="px-4 py-3 text-right">
                      <Badge variant="outline">{row[3]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="settings" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {config.actions.map((action) => (
              <div key={action.label} className="flex items-center justify-between rounded-lg border border-border bg-card p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <action.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <Label className="text-sm">{action.label}</Label>
                    <p className="text-xs text-muted-foreground">Configured for this company.</p>
                  </div>
                </div>
                <Button size="sm" variant="outline">Open</Button>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

const defaultMetrics = [
  { label: "Active", value: "0" },
  { label: "Pending", value: "0" },
  { label: "This Month", value: "0" },
  { label: "Alerts", value: "0" },
];

const defaultRows = [
  ["No records yet", "Setup", "System", "Ready"],
  ["Create first entry", "Action", "Operator", "Open"],
  ["Review configuration", "Settings", "Admin", "Ready"],
];

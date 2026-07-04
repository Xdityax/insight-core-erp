import { createFileRoute } from "@tanstack/react-router";
import { Cog, ShieldCheck, UsersRound } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin Panel · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Admin Panel",
        subtitle: "Users, roles, system settings, reports, and logs",
        icon: ShieldCheck,
        actions: [
          { label: "Manage Users", icon: UsersRound },
          { label: "Manage Roles", icon: ShieldCheck },
          { label: "System Settings", icon: Cog },
        ],
        sections: [
          {
            title: "User Management",
            description: "Admin controls for users and access roles.",
            items: ["Manage Users", "Manage Roles", "Super Admin", "Admin", "Accountant", "Operator", "Viewer"],
          },
          {
            title: "System Settings",
            description: "Company-level configuration for tax, invoices, and backups.",
            items: ["GST Settings", "Invoice Settings", "Backup Settings"],
          },
          {
            title: "Monitoring",
            description: "Administrative visibility for business and security health.",
            items: ["View Reports", "View Logs", "Login History"],
          },
        ],
      }}
    />
  ),
});

import { createFileRoute } from "@tanstack/react-router";
import { History, ShieldAlert, UserCheck } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/audit")({
  head: () => ({ meta: [{ title: "Audit & Logs · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Audit & Logs",
        subtitle: "Activity, login, data-change, and security history",
        icon: History,
        actions: [
          { label: "Activity Log", icon: History },
          { label: "Login Log", icon: UserCheck },
          { label: "Security Log", icon: ShieldAlert },
        ],
        sections: [
          {
            title: "Activity Tracking",
            description: "Company-wise user and data activity history.",
            items: ["User Activity Log", "Login Log", "Data Change Log"],
          },
          {
            title: "Security Logs",
            description: "Authentication and access events for administrators.",
            items: ["Failed Login Attempts", "Access History", "Session Events"],
          },
          {
            title: "Audit Use",
            description: "Soft deletes and voucher cancellations remain traceable.",
            items: ["Change Reason", "User Attribution", "Timestamp"],
          },
        ],
      }}
    />
  ),
});

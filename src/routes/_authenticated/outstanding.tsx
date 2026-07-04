import { createFileRoute } from "@tanstack/react-router";
import { BellRing, CalendarClock, WalletCards } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/outstanding")({
  head: () => ({ meta: [{ title: "Outstanding · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Outstanding Management",
        subtitle: "Receivables, payables, due dates, and follow-up tracking",
        icon: WalletCards,
        actions: [
          { label: "Send Reminder", icon: BellRing },
          { label: "Due Date View", icon: CalendarClock },
          { label: "Outstanding Report", icon: WalletCards },
        ],
        metrics: [
          { label: "Receivables", value: "₹0" },
          { label: "Payables", value: "₹0" },
          { label: "Overdue", value: "0" },
          { label: "Follow-ups", value: "0" },
        ],
        sections: [
          {
            title: "Receivables",
            description: "Customer balances and due tracking.",
            items: ["Customer Outstanding", "Due Date Tracking", "Payment History"],
          },
          {
            title: "Payables",
            description: "Supplier dues and payable aging.",
            items: ["Supplier Outstanding", "Due Date Tracking", "Purchase History"],
          },
          {
            title: "Features",
            description: "Reminder and collection workflow controls.",
            items: ["Reminder Notifications", "Follow-up Tracking", "Aging Buckets"],
          },
        ],
      }}
    />
  ),
});

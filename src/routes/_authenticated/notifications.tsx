import { createFileRoute } from "@tanstack/react-router";
import { BellRing, Mail, MessageSquareText } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [{ title: "Notifications · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Notifications System",
        subtitle: "Stock, payment, GST, email, SMS, and in-app alerts",
        icon: BellRing,
        actions: [
          { label: "New Alert Rule", icon: BellRing },
          { label: "Email Setup", icon: Mail },
          { label: "SMS Setup", icon: MessageSquareText },
        ],
        sections: [
          {
            title: "Alerts",
            description: "Operational triggers for business-critical events.",
            items: ["Low Stock Alert", "Payment Due Alert", "GST Due Alert"],
          },
          {
            title: "Delivery",
            description: "Notification channels for users and parties.",
            items: ["Email", "SMS", "In-App Notifications"],
          },
          {
            title: "Follow-up",
            description: "Reminder rules connect with outstanding and inventory modules.",
            items: ["Reminder Notifications", "Follow-up Tracking", "Escalation"],
          },
        ],
      }}
    />
  ),
});

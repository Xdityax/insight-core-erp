import { createFileRoute } from "@tanstack/react-router";
import { BadgeIndianRupee, Download, Printer, QrCode } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: "Billing · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Billing System",
        subtitle: "GST, tax, retail, and proforma invoice formats",
        icon: BadgeIndianRupee,
        actions: [
          { label: "Print Invoice", icon: Printer },
          { label: "Download PDF", icon: Download },
          { label: "Generate QR", icon: QrCode },
        ],
        sections: [
          {
            title: "Invoice Types",
            description: "Templates for B2B, retail, tax, and quotation workflows.",
            items: ["GST Invoice", "Tax Invoice", "Retail Invoice", "Proforma Invoice"],
          },
          {
            title: "Invoice Features",
            description: "Branding and machine-readable invoice output controls.",
            items: ["Auto Invoice Number", "QR Code", "Barcode", "Company Logo"],
          },
          {
            title: "Actions",
            description: "Operational commands exposed on sales invoices.",
            items: ["Generate Invoice", "Print Invoice", "Download PDF"],
          },
        ],
      }}
    />
  ),
});

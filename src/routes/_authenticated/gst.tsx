import { createFileRoute } from "@tanstack/react-router";
import { Calculator, Download, FileText, Percent } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/gst")({
  head: () => ({ meta: [{ title: "GST · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "GST Management",
        subtitle: "CGST, SGST, IGST, summaries, returns, and liability reports",
        icon: Percent,
        actions: [
          { label: "GST Summary", icon: Calculator },
          { label: "Export Return", icon: Download },
          { label: "Tax Liability", icon: FileText },
        ],
        metrics: [
          { label: "Output GST", value: "₹0" },
          { label: "Input Credit", value: "₹0" },
          { label: "Net Payable", value: "₹0" },
          { label: "Due Alerts", value: "0" },
        ],
        sections: [
          {
            title: "GST Types",
            description: "Tax split support for intra-state and inter-state transactions.",
            items: ["CGST", "SGST", "IGST"],
          },
          {
            title: "GST Features",
            description: "Automated tax calculation and return-ready summaries.",
            items: ["GST Calculation", "GST Reports", "GST Summary", "GST Return Data"],
          },
          {
            title: "Reports",
            description: "Return and liability views are also available from Reports.",
            items: ["GSTR-1", "GSTR-3B", "Tax Liability Report"],
          },
        ],
      }}
    />
  ),
});

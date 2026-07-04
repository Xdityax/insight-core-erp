import { createFileRoute } from "@tanstack/react-router";
import { Barcode, ScanBarcode, QrCode } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/barcodes")({
  head: () => ({ meta: [{ title: "Barcode & QR · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Barcode & QR System",
        subtitle: "Product and invoice barcode/QR generation and scanning",
        icon: Barcode,
        actions: [
          { label: "Generate Barcode", icon: Barcode },
          { label: "Scan Barcode", icon: ScanBarcode },
          { label: "Invoice QR", icon: QrCode },
        ],
        sections: [
          {
            title: "Barcode",
            description: "Generate and scan product codes for fast billing.",
            items: ["Generate Barcode", "Scan Barcode", "Product Lookup"],
          },
          {
            title: "QR Features",
            description: "QR assets for invoices, products, and mobile lookup.",
            items: ["Invoice QR", "Product QR", "Payment QR"],
          },
          {
            title: "Inventory Link",
            description: "Barcode actions connect to product search and stock movement.",
            items: ["Product Search", "Stock In", "Stock Out"],
          },
        ],
      }}
    />
  ),
});

import { createFileRoute } from "@tanstack/react-router";
import { FilePlus2, FileText, RotateCcw } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/vouchers")({
  head: () => ({ meta: [{ title: "Vouchers · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Voucher Management",
        subtitle: "Accounting and inventory vouchers with debit-credit posting",
        icon: FileText,
        actions: [
          { label: "New Voucher", icon: FilePlus2 },
          { label: "Reverse Voucher", icon: RotateCcw },
          { label: "Voucher Register", icon: FileText },
        ],
        sections: [
          {
            title: "Accounting Vouchers",
            description: "Core Tally-style voucher types for books.",
            items: ["Contra Voucher", "Payment Voucher", "Receipt Voucher", "Journal Voucher"],
          },
          {
            title: "Inventory Vouchers",
            description: "Transaction vouchers for sales, purchase, returns, and notes.",
            items: ["Sales Voucher", "Purchase Voucher", "Debit Note", "Credit Note"],
          },
          {
            title: "Posting Features",
            description: "Ledger entries and references are maintained for audit.",
            items: ["Debit/Credit Entries", "Auto Ledger Posting", "Voucher Register"],
          },
        ],
      }}
    />
  ),
});

import { createFileRoute } from "@tanstack/react-router";
import { CreditCard, ReceiptText, RotateCcw, Wallet } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/payments")({
  head: () => ({ meta: [{ title: "Payments · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Payment Management",
        subtitle: "Cash, UPI, card, and bank transfer receipts/refunds",
        icon: CreditCard,
        actions: [
          { label: "New Receipt", icon: ReceiptText },
          { label: "Refund", icon: RotateCcw },
          { label: "Cash Entry", icon: Wallet },
        ],
        sections: [
          {
            title: "Payment Methods",
            description: "Supported tender modes for sales, purchases, and vouchers.",
            items: ["Cash", "UPI", "Credit Card", "Debit Card", "Bank Transfer"],
          },
          {
            title: "Features",
            description: "Receipts and refunds can be linked to ledgers.",
            items: ["Payment Receipt", "Refund Management", "Settlement Tracking"],
          },
          {
            title: "Accounting Link",
            description: "Payments post into cash, bank, customer, and supplier ledgers.",
            items: ["Cash Ledger", "Bank Ledger", "Receipt Voucher", "Payment Voucher"],
          },
        ],
      }}
    />
  ),
});

import { createFileRoute } from "@tanstack/react-router";
import { FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/categories")({
  head: () => ({ meta: [{ title: "Categories · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Category Management",
        subtitle: "Product category masters and default GST grouping",
        icon: FolderTree,
        actions: [
          { label: "New Category", icon: Plus },
          { label: "Edit Category", icon: Pencil },
          { label: "Delete Category", icon: Trash2 },
        ],
        sections: [
          {
            title: "Default Categories",
            description: "Common Indian retail and trading category groups.",
            items: ["Electronics", "Grocery", "Medicines", "Hardware"],
          },
          {
            title: "Category Features",
            description: "Maintain product grouping for faster search and reporting.",
            items: ["Create Category", "Edit Category", "Delete Category"],
          },
          {
            title: "Reporting Link",
            description: "Categories feed top-category analytics and stock reports.",
            items: ["Top Categories", "Category Margin", "Category Stock"],
          },
        ],
      }}
    />
  ),
});

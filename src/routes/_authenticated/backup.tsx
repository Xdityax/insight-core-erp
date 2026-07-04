import { createFileRoute } from "@tanstack/react-router";
import { ArchiveRestore, DatabaseBackup, DownloadCloud } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/backup")({
  head: () => ({ meta: [{ title: "Backup & Restore · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Backup & Restore",
        subtitle: "Automatic backup, manual backup, and company-data restore",
        icon: DatabaseBackup,
        actions: [
          { label: "Manual Backup", icon: DatabaseBackup },
          { label: "Download Backup", icon: DownloadCloud },
          { label: "Restore Data", icon: ArchiveRestore },
        ],
        sections: [
          {
            title: "Backup",
            description: "Create recoverable snapshots for company data.",
            items: ["Automatic Backup", "Manual Backup", "Backup Settings"],
          },
          {
            title: "Restore",
            description: "Restore whole database or selected company data.",
            items: ["Restore Database", "Restore Company Data", "Restore Log"],
          },
          {
            title: "Safety",
            description: "Backup jobs are monitored from the admin panel.",
            items: ["Retention Policy", "Last Backup", "Verification"],
          },
        ],
      }}
    />
  ),
});

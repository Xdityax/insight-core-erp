import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Building2, Pencil, Plus, Trash2, Check } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth, type Company } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/companies")({
  head: () => ({ meta: [{ title: "Companies · SmartERP" }] }),
  component: CompaniesPage,
});

const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

const companySchema = z.object({
  name: z.string().trim().min(2, "Name too short").max(120),
  gst_number: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || gstRegex.test(v), "Invalid GSTIN (15 chars)"),
  pan_number: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || panRegex.test(v), "Invalid PAN (e.g. ABCDE1234F)"),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  state: z.string().trim().max(60).optional().or(z.literal("")),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});
type CompanyForm = z.infer<typeof companySchema>;

function CompaniesPage() {
  const { companies, currentCompany, setCurrentCompany, refresh, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);

  const startCreate = () => {
    setEditing(null);
    setOpen(true);
  };
  const startEdit = (c: Company) => {
    setEditing(c);
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Companies</h1>
          <p className="text-sm text-muted-foreground">
            {companies.length}/5 companies. Switch the active company from the top bar.
          </p>
        </div>
        <Button onClick={startCreate} disabled={companies.length >= 5}>
          <Plus className="mr-1 h-4 w-4" /> New company
        </Button>
      </div>

      {companies.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-card p-10 text-center">
          <Building2 className="mx-auto h-10 w-10 text-primary" />
          <p className="mt-4 text-sm text-muted-foreground">No companies yet.</p>
          <Button className="mt-4" onClick={startCreate}>
            Create your first company
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">GSTIN</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {companies.map((c) => {
                const isActive = c.id === currentCompany?.id;
                const isOwner = c.owner_id === user?.id;
                return (
                  <tr key={c.id} className={isActive ? "bg-accent/10" : ""}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{c.name}</span>
                        {isActive && (
                          <span className="rounded bg-success/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-success">
                            Active
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular text-xs">{c.gst_number ?? "—"}</td>
                    <td className="px-4 py-3 text-xs">{c.state ?? "—"}</td>
                    <td className="px-4 py-3 tabular text-xs">{c.phone ?? "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {!isActive && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void setCurrentCompany(c.id)}
                          >
                            <Check className="mr-1 h-3 w-3" /> Switch
                          </Button>
                        )}
                        {isOwner && (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => startEdit(c)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <DeleteButton company={c} onDeleted={refresh} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CompanyDialog
        open={open}
        onOpenChange={setOpen}
        editing={editing}
        onSaved={async () => {
          await refresh();
          setOpen(false);
        }}
      />
    </div>
  );
}

function CompanyDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Company | null;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const form = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    values: editing
      ? {
          name: editing.name,
          gst_number: editing.gst_number ?? "",
          pan_number: editing.pan_number ?? "",
          address: editing.address ?? "",
          state: editing.state ?? "",
          email: editing.email ?? "",
          phone: editing.phone ?? "",
        }
      : {
          name: "",
          gst_number: "",
          pan_number: "",
          address: "",
          state: "",
          email: "",
          phone: "",
        },
  });

  const onSubmit = async (v: CompanyForm) => {
    if (!user) return;
    const payload = {
      name: v.name,
      gst_number: v.gst_number || null,
      pan_number: v.pan_number || null,
      address: v.address || null,
      state: v.state || null,
      email: v.email || null,
      phone: v.phone || null,
    };
    if (editing) {
      const { error } = await supabase.from("companies").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Company updated");
    } else {
      const { error } = await supabase
        .from("companies")
        .insert({ ...payload, owner_id: user.id });
      if (error) return toast.error(error.message);
      toast.success("Company created");
    }
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit company" : "New company"}</DialogTitle>
          <DialogDescription>
            GSTIN and PAN are validated against Indian formats.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          <Field
            label="Company name"
            error={form.formState.errors.name?.message}
            required
          >
            <Input {...form.register("name")} placeholder="Acme Traders Pvt Ltd" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="GSTIN" error={form.formState.errors.gst_number?.message}>
              <Input
                {...form.register("gst_number")}
                placeholder="22AAAAA0000A1Z5"
                className="tabular uppercase"
              />
            </Field>
            <Field label="PAN" error={form.formState.errors.pan_number?.message}>
              <Input
                {...form.register("pan_number")}
                placeholder="ABCDE1234F"
                className="tabular uppercase"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State">
              <Input {...form.register("state")} placeholder="Maharashtra" />
            </Field>
            <Field label="Phone">
              <Input {...form.register("phone")} placeholder="+91 …" />
            </Field>
          </div>
          <Field label="Email" error={form.formState.errors.email?.message}>
            <Input type="email" {...form.register("email")} />
          </Field>
          <Field label="Address">
            <Input {...form.register("address")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {editing ? "Save changes" : "Create company"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  error,
  required,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label className="text-xs">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      <div className="mt-1">{children}</div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

function DeleteButton({ company, onDeleted }: { company: Company; onDeleted: () => void }) {
  const onConfirm = async () => {
    const { error } = await supabase
      .from("companies")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", company.id);
    if (error) return toast.error(error.message);
    toast.success("Company deleted");
    onDeleted();
  };
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{company.name}"?</AlertDialogTitle>
          <AlertDialogDescription>
            This soft-deletes the company. Data is retained but hidden from the workspace.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

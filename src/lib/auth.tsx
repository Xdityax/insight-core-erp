import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole =
  | "super_admin"
  | "company_owner"
  | "accountant"
  | "sales_executive"
  | "inventory_manager";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  current_company_id: string | null;
}

export interface Company {
  id: string;
  name: string;
  gst_number: string | null;
  pan_number: string | null;
  address: string | null;
  state: string | null;
  email: string | null;
  phone: string | null;
  financial_year_start: string;
  currency: string;
  owner_id: string;
  created_at: string;
}

interface AuthCtx {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  companies: Company[];
  currentCompany: Company | null;
  roles: AppRole[];
  loading: boolean;
  refresh: () => Promise<void>;
  setCurrentCompany: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async (uid: string) => {
    const [{ data: prof }, { data: comps }, { data: rs }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase
        .from("companies")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: true }),
      supabase.from("user_roles").select("role").eq("user_id", uid),
    ]);
    setProfile(prof as Profile | null);
    setCompanies((comps ?? []) as Company[]);
    setRoles(((rs ?? []) as { role: AppRole }[]).map((r) => r.role));
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s);
      if (s?.user) {
        // Defer DB calls to avoid deadlock per Supabase guidance
        setTimeout(() => {
          void loadAll(s.user.id);
        }, 0);
      } else {
        setProfile(null);
        setCompanies([]);
        setRoles([]);
      }
    });

    void supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session?.user) await loadAll(data.session.user.id);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const refresh = async () => {
    if (session?.user) await loadAll(session.user.id);
  };

  const setCurrentCompany = async (id: string) => {
    if (!session?.user) return;
    await supabase.from("profiles").update({ current_company_id: id }).eq("id", session.user.id);
    setProfile((p) => (p ? { ...p, current_company_id: id } : p));
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const currentCompany =
    companies.find((c) => c.id === profile?.current_company_id) ?? companies[0] ?? null;

  return (
    <Ctx.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        companies,
        currentCompany,
        roles,
        loading,
        refresh,
        setCurrentCompany,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
}

export function hasRole(roles: AppRole[], ...allowed: AppRole[]) {
  return roles.some((r) => allowed.includes(r));
}

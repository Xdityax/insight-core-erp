-- Consolidated Supabase schema from existing local migrations
-- Run this in Supabase SQL editor or via your database connection to create the full schema.

-- ============ ENUMS ============
CREATE TYPE public.app_role AS ENUM (
  'super_admin',
  'company_owner',
  'accountant',
  'sales_executive',
  'inventory_manager'
);

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  current_company_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- ============ COMPANIES ============
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  gst_number TEXT,
  pan_number TEXT,
  address TEXT,
  state TEXT,
  email TEXT,
  phone TEXT,
  financial_year_start DATE NOT NULL DEFAULT (date_trunc('year', now()))::date,
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_companies_owner ON public.companies(owner_id) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies TO authenticated;
GRANT ALL ON public.companies TO service_role;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- ============ USER_ROLES (per-company role assignment) ============
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, company_id, role)
);

CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX idx_user_roles_company ON public.user_roles(company_id);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- ============ SECURITY DEFINER HELPERS ============
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _company_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND (company_id = _company_id OR company_id IS NULL)
  );
$$;

CREATE OR REPLACE FUNCTION public.has_company_access(_user_id UUID, _company_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND (company_id = _company_id OR company_id IS NULL)
  )
  OR EXISTS (
    SELECT 1 FROM public.companies
    WHERE id = _company_id AND owner_id = _user_id AND deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'super_admin'
  );
$$;

-- ============ COMPANIES POLICIES ============
CREATE POLICY "Members view their companies" ON public.companies
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND (owner_id = auth.uid() OR public.has_company_access(auth.uid(), id)));
CREATE POLICY "Authenticated create companies" ON public.companies
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Owners update company" ON public.companies
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), id, 'company_owner'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), id, 'company_owner'));
CREATE POLICY "Owners delete company" ON public.companies
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- ============ USER_ROLES POLICIES ============
CREATE POLICY "Users view own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owners view company roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (
    company_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id = user_roles.company_id AND c.owner_id = auth.uid()
    )
  );

-- ============ TRIGGERS ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_new_company()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  company_count INT;
BEGIN
  SELECT COUNT(*) INTO company_count
  FROM public.companies
  WHERE owner_id = NEW.owner_id AND deleted_at IS NULL AND id <> NEW.id;

  IF company_count >= 5 THEN
    RAISE EXCEPTION 'Maximum of 5 companies allowed per account';
  END IF;

  INSERT INTO public.user_roles (user_id, company_id, role)
  VALUES (NEW.owner_id, NEW.id, 'company_owner')
  ON CONFLICT DO NOTHING;

  UPDATE public.profiles
  SET current_company_id = COALESCE(current_company_id, NEW.id),
      updated_at = now()
  WHERE id = NEW.owner_id;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_company_created
  AFTER INSERT ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_company();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_companies_updated BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Phase 2: Masters (Customers, Suppliers, Products + Inventory)

-- ============ CUSTOMERS ============
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  gst_number text,
  pan_number text,
  email text,
  phone text,
  billing_address text,
  shipping_address text,
  state text,
  state_code text,
  credit_limit numeric(14,2) NOT NULL DEFAULT 0,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customers_company_idx ON public.customers(company_id) WHERE deleted_at IS NULL;
CREATE INDEX customers_name_idx ON public.customers(company_id, lower(name));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view customers" ON public.customers FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members insert customers" ON public.customers FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members update customers" ON public.customers FOR UPDATE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id))
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members delete customers" ON public.customers FOR DELETE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));

CREATE TRIGGER customers_set_updated_at BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ SUPPLIERS ============
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  gst_number text,
  pan_number text,
  email text,
  phone text,
  billing_address text,
  state text,
  state_code text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  payment_terms_days int NOT NULL DEFAULT 0,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX suppliers_company_idx ON public.suppliers(company_id) WHERE deleted_at IS NULL;
CREATE INDEX suppliers_name_idx ON public.suppliers(company_id, lower(name));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view suppliers" ON public.suppliers FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members insert suppliers" ON public.suppliers FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members update suppliers" ON public.suppliers FOR UPDATE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id))
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members delete suppliers" ON public.suppliers FOR DELETE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));

CREATE TRIGGER suppliers_set_updated_at BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ PRODUCTS / INVENTORY ============
CREATE TYPE public.product_type AS ENUM ('goods', 'service');
CREATE TYPE public.stock_movement_type AS ENUM ('opening', 'purchase', 'sale', 'adjustment', 'return_in', 'return_out');

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sku text NOT NULL,
  name text NOT NULL,
  description text,
  product_type public.product_type NOT NULL DEFAULT 'goods',
  hsn_code text,
  sac_code text,
  unit text NOT NULL DEFAULT 'NOS',
  gst_rate numeric(5,2) NOT NULL DEFAULT 18.00,
  sale_price numeric(14,2) NOT NULL DEFAULT 0,
  purchase_price numeric(14,2) NOT NULL DEFAULT 0,
  opening_stock numeric(14,3) NOT NULL DEFAULT 0,
  current_stock numeric(14,3) NOT NULL DEFAULT 0,
  reorder_level numeric(14,3) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, sku)
);
CREATE INDEX products_company_idx ON public.products(company_id) WHERE deleted_at IS NULL;
CREATE INDEX products_name_idx ON public.products(company_id, lower(name));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view products" ON public.products FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members insert products" ON public.products FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members update products" ON public.products FOR UPDATE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id))
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members delete products" ON public.products FOR DELETE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));

CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ STOCK MOVEMENTS ============
CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type public.stock_movement_type NOT NULL,
  quantity numeric(14,3) NOT NULL,
  unit_cost numeric(14,2) NOT NULL DEFAULT 0,
  reference text,
  notes text,
  movement_date date NOT NULL DEFAULT current_date,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_product_idx ON public.stock_movements(product_id, movement_date DESC);
CREATE INDEX stock_movements_company_idx ON public.stock_movements(company_id, movement_date DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view stock movements" ON public.stock_movements FOR SELECT TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members insert stock movements" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members update stock movements" ON public.stock_movements FOR UPDATE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id))
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "Members delete stock movements" ON public.stock_movements FOR DELETE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));

CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  delta numeric(14,3);
  old_delta numeric(14,3);
BEGIN
  IF TG_OP = 'INSERT' THEN
    delta := CASE
      WHEN NEW.movement_type IN ('opening','purchase','return_in') THEN NEW.quantity
      WHEN NEW.movement_type IN ('sale','return_out') THEN -NEW.quantity
      ELSE NEW.quantity
    END;
    UPDATE public.products SET current_stock = current_stock + delta, updated_at = now()
      WHERE id = NEW.product_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    old_delta := CASE
      WHEN OLD.movement_type IN ('opening','purchase','return_in') THEN OLD.quantity
      WHEN OLD.movement_type IN ('sale','return_out') THEN -OLD.quantity
      ELSE OLD.quantity
    END;
    UPDATE public.products SET current_stock = current_stock - old_delta, updated_at = now()
      WHERE id = OLD.product_id;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    old_delta := CASE
      WHEN OLD.movement_type IN ('opening','purchase','return_in') THEN OLD.quantity
      WHEN OLD.movement_type IN ('sale','return_out') THEN -OLD.quantity
      ELSE OLD.quantity
    END;
    delta := CASE
      WHEN NEW.movement_type IN ('opening','purchase','return_in') THEN NEW.quantity
      WHEN NEW.movement_type IN ('sale','return_out') THEN -NEW.quantity
      ELSE NEW.quantity
    END;
    UPDATE public.products SET current_stock = current_stock - old_delta + delta, updated_at = now()
      WHERE id = NEW.product_id;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER stock_movements_apply
AFTER INSERT OR UPDATE OR DELETE ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

-- ============ STATUS ENUM ============
CREATE TYPE public.doc_status AS ENUM ('draft','posted','cancelled');

-- ============ SALES INVOICES ============
CREATE TABLE public.sales_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  invoice_no_seq integer NOT NULL,
  invoice_no text NOT NULL,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  place_of_supply text,
  status public.doc_status NOT NULL DEFAULT 'draft',
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  discount_total numeric(14,2) NOT NULL DEFAULT 0,
  cgst_total numeric(14,2) NOT NULL DEFAULT 0,
  sgst_total numeric(14,2) NOT NULL DEFAULT 0,
  igst_total numeric(14,2) NOT NULL DEFAULT 0,
  round_off numeric(14,2) NOT NULL DEFAULT 0,
  total numeric(14,2) NOT NULL DEFAULT 0,
  notes text,
  deleted_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, invoice_no)
);

CREATE TABLE public.sales_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE RESTRICT,
  description text NOT NULL,
  hsn_code text,
  quantity numeric(14,3) NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT 'NOS',
  rate numeric(14,2) NOT NULL DEFAULT 0,
  discount_pct numeric(5,2) NOT NULL DEFAULT 0,
  taxable_amount numeric(14,2) NOT NULL DEFAULT 0,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0,
  cgst numeric(14,2) NOT NULL DEFAULT 0,
  sgst numeric(14,2) NOT NULL DEFAULT 0,
  igst numeric(14,2) NOT NULL DEFAULT 0,
  line_total numeric(14,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_invoices TO authenticated;
GRANT ALL ON public.sales_invoices TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_invoice_items TO authenticated;
GRANT ALL ON public.sales_invoice_items TO service_role;

ALTER TABLE public.sales_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sales_invoices_select" ON public.sales_invoices FOR SELECT TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "sales_invoices_insert" ON public.sales_invoices FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "sales_invoices_update" ON public.sales_invoices FOR UPDATE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "sales_invoices_delete" ON public.sales_invoices FOR DELETE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));

CREATE POLICY "sales_invoice_items_all" ON public.sales_invoice_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sales_invoices i WHERE i.id = invoice_id AND public.has_company_access(auth.uid(), i.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.sales_invoices i WHERE i.id = invoice_id AND public.has_company_access(auth.uid(), i.company_id)));

CREATE INDEX idx_sales_invoices_company ON public.sales_invoices(company_id, invoice_date DESC);
CREATE INDEX idx_sales_invoices_customer ON public.sales_invoices(customer_id);
CREATE INDEX idx_sales_invoice_items_invoice ON public.sales_invoice_items(invoice_id);

CREATE TRIGGER trg_sales_invoices_updated BEFORE UPDATE ON public.sales_invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ PURCHASE BILLS ============
CREATE TABLE public.purchase_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  bill_no_seq integer NOT NULL,
  bill_no text NOT NULL,
  supplier_invoice_no text,
  bill_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  place_of_supply text,
  status public.doc_status NOT NULL DEFAULT 'draft',
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  discount_total numeric(14,2) NOT NULL DEFAULT 0,
  cgst_total numeric(14,2) NOT NULL DEFAULT 0,
  sgst_total numeric(14,2) NOT NULL DEFAULT 0,
  igst_total numeric(14,2) NOT NULL DEFAULT 0,
  round_off numeric(14,2) NOT NULL DEFAULT 0,
  total numeric(14,2) NOT NULL DEFAULT 0,
  notes text,
  deleted_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, bill_no)
);

CREATE TABLE public.purchase_bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE RESTRICT,
  description text NOT NULL,
  hsn_code text,
  quantity numeric(14,3) NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT 'NOS',
  rate numeric(14,2) NOT NULL DEFAULT 0,
  discount_pct numeric(5,2) NOT NULL DEFAULT 0,
  taxable_amount numeric(14,2) NOT NULL DEFAULT 0,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0,
  cgst numeric(14,2) NOT NULL DEFAULT 0,
  sgst numeric(14,2) NOT NULL DEFAULT 0,
  igst numeric(14,2) NOT NULL DEFAULT 0,
  line_total numeric(14,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_bills TO authenticated;
GRANT ALL ON public.purchase_bills TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_bill_items TO authenticated;
GRANT ALL ON public.purchase_bill_items TO service_role;

ALTER TABLE public.purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bill_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "purchase_bills_select" ON public.purchase_bills FOR SELECT TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "purchase_bills_insert" ON public.purchase_bills FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "purchase_bills_update" ON public.purchase_bills FOR UPDATE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "purchase_bills_delete" ON public.purchase_bills FOR DELETE TO authenticated
  USING (public.has_company_access(auth.uid(), company_id));

CREATE POLICY "purchase_bill_items_all" ON public.purchase_bill_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_bills b WHERE b.id = bill_id AND public.has_company_access(auth.uid(), b.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_bills b WHERE b.id = bill_id AND public.has_company_access(auth.uid(), b.company_id)));

CREATE INDEX idx_purchase_bills_company ON public.purchase_bills(company_id, bill_date DESC);
CREATE INDEX idx_purchase_bills_supplier ON public.purchase_bills(supplier_id);
CREATE INDEX idx_purchase_bill_items_bill ON public.purchase_bill_items(bill_id);

CREATE TRIGGER trg_purchase_bills_updated BEFORE UPDATE ON public.purchase_bills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.assign_sales_invoice_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE next_seq integer;
BEGIN
  IF NEW.invoice_no_seq IS NULL OR NEW.invoice_no_seq = 0 THEN
    SELECT COALESCE(MAX(invoice_no_seq),0)+1 INTO next_seq FROM public.sales_invoices WHERE company_id = NEW.company_id;
    NEW.invoice_no_seq := next_seq;
  END IF;
  IF NEW.invoice_no IS NULL OR NEW.invoice_no = '' THEN
    NEW.invoice_no := 'INV-' || LPAD(NEW.invoice_no_seq::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sales_invoices_no BEFORE INSERT ON public.sales_invoices
  FOR EACH ROW EXECUTE FUNCTION public.assign_sales_invoice_no();

CREATE OR REPLACE FUNCTION public.assign_purchase_bill_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE next_seq integer;
BEGIN
  IF NEW.bill_no_seq IS NULL OR NEW.bill_no_seq = 0 THEN
    SELECT COALESCE(MAX(bill_no_seq),0)+1 INTO next_seq FROM public.purchase_bills WHERE company_id = NEW.company_id;
    NEW.bill_no_seq := next_seq;
  END IF;
  IF NEW.bill_no IS NULL OR NEW.bill_no = '' THEN
    NEW.bill_no := 'BILL-' || LPAD(NEW.bill_no_seq::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_purchase_bills_no BEFORE INSERT ON public.purchase_bills
  FOR EACH ROW EXECUTE FUNCTION public.assign_purchase_bill_no();

CREATE OR REPLACE FUNCTION public.sync_sales_invoice_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted')
     OR (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN
    INSERT INTO public.stock_movements (company_id, product_id, movement_type, quantity, unit_cost, reference, notes, created_by, movement_date)
    SELECT NEW.company_id, i.product_id, 'sale', i.quantity, i.rate, NEW.invoice_no, 'Sales Invoice ' || NEW.invoice_no, NEW.created_by, NEW.invoice_date
    FROM public.sales_invoice_items i
    JOIN public.products p ON p.id = i.product_id
    WHERE i.invoice_id = NEW.id AND p.product_type = 'goods';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    DELETE FROM public.stock_movements
    WHERE company_id = NEW.company_id AND movement_type = 'sale' AND reference = NEW.invoice_no;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sales_invoice_stock AFTER INSERT OR UPDATE OF status ON public.sales_invoices
  FOR EACH ROW EXECUTE FUNCTION public.sync_sales_invoice_stock();

CREATE OR REPLACE FUNCTION public.sync_purchase_bill_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted')
     OR (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN
    INSERT INTO public.stock_movements (company_id, product_id, movement_type, quantity, unit_cost, reference, notes, created_by, movement_date)
    SELECT NEW.company_id, i.product_id, 'purchase', i.quantity, i.rate, NEW.bill_no, 'Purchase Bill ' || NEW.bill_no, NEW.created_by, NEW.bill_date
    FROM public.purchase_bill_items i
    JOIN public.products p ON p.id = i.product_id
    WHERE i.bill_id = NEW.id AND p.product_type = 'goods';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    DELETE FROM public.stock_movements
    WHERE company_id = NEW.company_id AND movement_type = 'purchase' AND reference = NEW.bill_no;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_purchase_bill_stock AFTER INSERT OR UPDATE OF status ON public.purchase_bills
  FOR EACH ROW EXECUTE FUNCTION public.sync_purchase_bill_stock();

-- ===== ENUMS =====
CREATE TYPE public.ledger_nature AS ENUM ('assets','liabilities','income','expense','equity');
CREATE TYPE public.voucher_type AS ENUM ('journal','payment','receipt','contra','sales','purchase');

-- ===== LEDGER GROUPS =====
CREATE TABLE public.ledger_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  nature public.ledger_nature NOT NULL,
  parent_id uuid REFERENCES public.ledger_groups(id) ON DELETE SET NULL,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ledger_groups TO authenticated;
GRANT ALL ON public.ledger_groups TO service_role;
ALTER TABLE public.ledger_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lg_select" ON public.ledger_groups FOR SELECT TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "lg_insert" ON public.ledger_groups FOR INSERT TO authenticated WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "lg_update" ON public.ledger_groups FOR UPDATE TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "lg_delete" ON public.ledger_groups FOR DELETE TO authenticated USING (public.has_company_access(auth.uid(), company_id) AND NOT is_system);
CREATE TRIGGER trg_lg_updated BEFORE UPDATE ON public.ledger_groups FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===== LEDGERS =====
CREATE TABLE public.ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.ledger_groups(id) ON DELETE RESTRICT,
  name text NOT NULL,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  opening_balance_type text NOT NULL DEFAULT 'debit' CHECK (opening_balance_type IN ('debit','credit')),
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  bank_account_no text,
  bank_name text,
  ifsc text,
  is_system boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ledgers TO authenticated;
GRANT ALL ON public.ledgers TO service_role;
ALTER TABLE public.ledgers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "l_select" ON public.ledgers FOR SELECT TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "l_insert" ON public.ledgers FOR INSERT TO authenticated WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "l_update" ON public.ledgers FOR UPDATE TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "l_delete" ON public.ledgers FOR DELETE TO authenticated USING (public.has_company_access(auth.uid(), company_id) AND NOT is_system);
CREATE TRIGGER trg_l_updated BEFORE UPDATE ON public.ledgers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX idx_ledgers_company ON public.ledgers(company_id);
CREATE INDEX idx_ledgers_customer ON public.ledgers(customer_id);
CREATE INDEX idx_ledgers_supplier ON public.ledgers(supplier_id);

-- ===== VOUCHERS =====
CREATE TABLE public.vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  voucher_type public.voucher_type NOT NULL,
  voucher_no text NOT NULL,
  voucher_no_seq integer NOT NULL DEFAULT 0,
  voucher_date date NOT NULL DEFAULT CURRENT_DATE,
  narration text,
  reference text,
  total_amount numeric(14,2) NOT NULL DEFAULT 0,
  status public.doc_status NOT NULL DEFAULT 'posted',
  source_invoice_id uuid REFERENCES public.sales_invoices(id) ON DELETE CASCADE,
  source_bill_id uuid REFERENCES public.purchase_bills(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, voucher_type, voucher_no_seq)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vouchers TO authenticated;
GRANT ALL ON public.vouchers TO service_role;
ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "v_select" ON public.vouchers FOR SELECT TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "v_insert" ON public.vouchers FOR INSERT TO authenticated WITH CHECK (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "v_update" ON public.vouchers FOR UPDATE TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE POLICY "v_delete" ON public.vouchers FOR DELETE TO authenticated USING (public.has_company_access(auth.uid(), company_id));
CREATE TRIGGER trg_v_updated BEFORE UPDATE ON public.vouchers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX idx_vouchers_company_date ON public.vouchers(company_id, voucher_date);

-- ===== VOUCHER ENTRIES =====
CREATE TABLE public.voucher_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES public.vouchers(id) ON DELETE CASCADE,
  ledger_id uuid NOT NULL REFERENCES public.ledgers(id) ON DELETE RESTRICT,
  debit numeric(14,2) NOT NULL DEFAULT 0,
  credit numeric(14,2) NOT NULL DEFAULT 0,
  narration text,
  line_no integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voucher_entries TO authenticated;
GRANT ALL ON public.voucher_entries TO service_role;
ALTER TABLE public.voucher_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ve_all" ON public.voucher_entries FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vouchers v WHERE v.id = voucher_id AND public.has_company_access(auth.uid(), v.company_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vouchers v WHERE v.id = voucher_id AND public.has_company_access(auth.uid(), v.company_id)));
CREATE INDEX idx_ve_voucher ON public.voucher_entries(voucher_id);
CREATE INDEX idx_ve_ledger ON public.voucher_entries(ledger_id);

-- ===== VOUCHER NUMBERING =====
CREATE OR REPLACE FUNCTION public.assign_voucher_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE next_seq integer; prefix text;
BEGIN
  IF NEW.voucher_no_seq IS NULL OR NEW.voucher_no_seq = 0 THEN
    SELECT COALESCE(MAX(voucher_no_seq),0)+1 INTO next_seq
      FROM public.vouchers WHERE company_id = NEW.company_id AND voucher_type = NEW.voucher_type;
    NEW.voucher_no_seq := next_seq;
  END IF;
  IF NEW.voucher_no IS NULL OR NEW.voucher_no = '' THEN
    prefix := CASE NEW.voucher_type
      WHEN 'journal' THEN 'JV'
      WHEN 'payment' THEN 'PV'
      WHEN 'receipt' THEN 'RV'
      WHEN 'contra' THEN 'CV'
      WHEN 'sales' THEN 'SV'
      WHEN 'purchase' THEN 'PUV'
    END;
    NEW.voucher_no := prefix || '-' || LPAD(NEW.voucher_no_seq::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_voucher_no BEFORE INSERT ON public.vouchers
FOR EACH ROW EXECUTE FUNCTION public.assign_voucher_no();

-- ===== SEED CHART OF ACCOUNTS =====
CREATE OR REPLACE FUNCTION public.seed_chart_of_accounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g_ca uuid; g_cl uuid; g_inc uuid; g_exp uuid; g_eq uuid;
  g_bank uuid; g_cash uuid; g_debt uuid; g_cred uuid; g_dut uuid;
BEGIN
  INSERT INTO public.ledger_groups(company_id,name,nature,is_system) VALUES
    (NEW.id,'Current Assets','assets',true) RETURNING id INTO g_ca;
  INSERT INTO public.ledger_groups(company_id,name,nature,is_system) VALUES
    (NEW.id,'Current Liabilities','liabilities',true) RETURNING id INTO g_cl;
  INSERT INTO public.ledger_groups(company_id,name,nature,is_system) VALUES
    (NEW.id,'Direct Income','income',true) RETURNING id INTO g_inc;
  INSERT INTO public.ledger_groups(company_id,name,nature,is_system) VALUES
    (NEW.id,'Direct Expenses','expense',true) RETURNING id INTO g_exp;
  INSERT INTO public.ledger_groups(company_id,name,nature,is_system) VALUES
    (NEW.id,'Capital Account','equity',true) RETURNING id INTO g_eq;
  INSERT INTO public.ledger_groups(company_id,name,nature,parent_id,is_system) VALUES
    (NEW.id,'Bank Accounts','assets',g_ca,true) RETURNING id INTO g_bank;
  INSERT INTO public.ledger_groups(company_id,name,nature,parent_id,is_system) VALUES
    (NEW.id,'Cash-in-Hand','assets',g_ca,true) RETURNING id INTO g_cash;
  INSERT INTO public.ledger_groups(company_id,name,nature,parent_id,is_system) VALUES
    (NEW.id,'Sundry Debtors','assets',g_ca,true) RETURNING id INTO g_debt;
  INSERT INTO public.ledger_groups(company_id,name,nature,parent_id,is_system) VALUES
    (NEW.id,'Sundry Creditors','liabilities',g_cl,true) RETURNING id INTO g_cred;
  INSERT INTO public.ledger_groups(company_id,name,nature,parent_id,is_system) VALUES
    (NEW.id,'Duties & Taxes','liabilities',g_cl,true) RETURNING id INTO g_dut;

  INSERT INTO public.ledgers(company_id,group_id,name,is_system) VALUES
    (NEW.id,g_cash,'Cash',true),
    (NEW.id,g_inc,'Sales',true),
    (NEW.id,g_exp,'Purchases',true),
    (NEW.id,g_dut,'Output CGST',true),
    (NEW.id,g_dut,'Output SGST',true),
    (NEW.id,g_dut,'Output IGST',true),
    (NEW.id,g_dut,'Input CGST',true),
    (NEW.id,g_dut,'Input SGST',true),
    (NEW.id,g_dut,'Input IGST',true),
    (NEW.id,g_inc,'Round Off',true),
    (NEW.id,g_inc,'Discount Given',true),
    (NEW.id,g_eq,'Owner Capital',true);
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_seed_coa AFTER INSERT ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.seed_chart_of_accounts();

DO $$ DECLARE c record; BEGIN
  FOR c IN SELECT id FROM public.companies WHERE deleted_at IS NULL LOOP
    IF NOT EXISTS (SELECT 1 FROM public.ledger_groups WHERE company_id = c.id) THEN
      PERFORM public.seed_chart_of_accounts() FROM (SELECT c.id AS id) AS NEW;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.create_customer_ledger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g uuid;
BEGIN
  SELECT id INTO g FROM public.ledger_groups WHERE company_id = NEW.company_id AND name = 'Sundry Debtors' LIMIT 1;
  IF g IS NOT NULL THEN
    INSERT INTO public.ledgers(company_id,group_id,name,customer_id,is_system)
    VALUES (NEW.company_id, g, NEW.name || ' (Customer)', NEW.id, true)
    ON CONFLICT (company_id, name) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_cust_ledger AFTER INSERT ON public.customers
FOR EACH ROW EXECUTE FUNCTION public.create_customer_ledger();

CREATE OR REPLACE FUNCTION public.create_supplier_ledger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g uuid;
BEGIN
  SELECT id INTO g FROM public.ledger_groups WHERE company_id = NEW.company_id AND name = 'Sundry Creditors' LIMIT 1;
  IF g IS NOT NULL THEN
    INSERT INTO public.ledgers(company_id,group_id,name,supplier_id,is_system)
    VALUES (NEW.company_id, g, NEW.name || ' (Supplier)', NEW.id, true)
    ON CONFLICT (company_id, name) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_supp_ledger AFTER INSERT ON public.suppliers
FOR EACH ROW EXECUTE FUNCTION public.create_supplier_ledger();

INSERT INTO public.ledgers(company_id,group_id,name,customer_id,is_system)
SELECT c.company_id, lg.id, c.name || ' (Customer)', c.id, true
FROM public.customers c
JOIN public.ledger_groups lg ON lg.company_id = c.company_id AND lg.name = 'Sundry Debtors'
ON CONFLICT (company_id, name) DO NOTHING;

INSERT INTO public.ledgers(company_id,group_id,name,supplier_id,is_system)
SELECT s.company_id, lg.id, s.name || ' (Supplier)', s.id, true
FROM public.suppliers s
JOIN public.ledger_groups lg ON lg.company_id = s.company_id AND lg.name = 'Sundry Creditors'
ON CONFLICT (company_id, name) DO NOTHING;

CREATE OR REPLACE FUNCTION public.post_sales_voucher()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid; party_ledger uuid;
  l_sales uuid; l_cgst uuid; l_sgst uuid; l_igst uuid; l_round uuid;
  taxable numeric(14,2);
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted') OR
     (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN
    taxable := COALESCE(NEW.subtotal,0) - COALESCE(NEW.discount_total,0);
    SELECT id INTO party_ledger FROM public.ledgers WHERE company_id = NEW.company_id AND customer_id = NEW.customer_id LIMIT 1;
    SELECT id INTO l_sales FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Sales' LIMIT 1;
    SELECT id INTO l_cgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Output CGST' LIMIT 1;
    SELECT id INTO l_sgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Output SGST' LIMIT 1;
    SELECT id INTO l_igst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Output IGST' LIMIT 1;
    SELECT id INTO l_round FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Round Off' LIMIT 1;
    IF party_ledger IS NULL OR l_sales IS NULL THEN RETURN NEW; END IF;
    INSERT INTO public.vouchers(company_id, voucher_type, voucher_date, narration, reference, total_amount, source_invoice_id, created_by)
    VALUES (NEW.company_id, 'sales', NEW.invoice_date, 'Auto: Sales Invoice ' || NEW.invoice_no, NEW.invoice_no, NEW.total, NEW.id, NEW.created_by)
    RETURNING id INTO v_id;
    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, party_ledger, NEW.total, 0, 1),
           (v_id, l_sales, 0, taxable, 2);
    IF COALESCE(NEW.cgst_total,0) > 0 AND l_cgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_cgst, 0, NEW.cgst_total, 3);
    END IF;
    IF COALESCE(NEW.sgst_total,0) > 0 AND l_sgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_sgst, 0, NEW.sgst_total, 4);
    END IF;
    IF COALESCE(NEW.igst_total,0) > 0 AND l_igst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_igst, 0, NEW.igst_total, 5);
    END IF;
    IF COALESCE(NEW.round_off,0) <> 0 AND l_round IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_round, CASE WHEN NEW.round_off < 0 THEN -NEW.round_off ELSE 0 END,
                              CASE WHEN NEW.round_off > 0 THEN NEW.round_off ELSE 0 END, 6);
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    DELETE FROM public.vouchers WHERE source_invoice_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.post_purchase_voucher()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid; party_ledger uuid;
  l_purch uuid; l_cgst uuid; l_sgst uuid; l_igst uuid; l_round uuid;
  taxable numeric(14,2);
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted') OR
     (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN
    taxable := COALESCE(NEW.subtotal,0) - COALESCE(NEW.discount_total,0);
    SELECT id INTO party_ledger FROM public.ledgers WHERE company_id = NEW.company_id AND supplier_id = NEW.supplier_id LIMIT 1;
    SELECT id INTO l_purch FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Purchases' LIMIT 1;
    SELECT id INTO l_cgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Input CGST' LIMIT 1;
    SELECT id INTO l_sgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Input SGST' LIMIT 1;
    SELECT id INTO l_igst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Input IGST' LIMIT 1;
    SELECT id INTO l_round FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Round Off' LIMIT 1;
    IF party_ledger IS NULL OR l_purch IS NULL THEN RETURN NEW; END IF;
    INSERT INTO public.vouchers(company_id, voucher_type, voucher_date, narration, reference, total_amount, source_bill_id, created_by)
    VALUES (NEW.company_id, 'purchase', NEW.bill_date, 'Auto: Purchase Bill ' || NEW.bill_no, NEW.bill_no, NEW.total, NEW.id, NEW.created_by)
    RETURNING id INTO v_id;
    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, l_purch, taxable, 0, 1);
    IF COALESCE(NEW.cgst_total,0) > 0 AND l_cgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_cgst, NEW.cgst_total, 0, 2);
    END IF;
    IF COALESCE(NEW.sgst_total,0) > 0 AND l_sgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_sgst, 0, NEW.sgst_total, 3);
    END IF;
    DELETE FROM public.voucher_entries WHERE voucher_id = v_id AND line_no = 3 AND credit > 0;
    IF COALESCE(NEW.sgst_total,0) > 0 AND l_sgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_sgst, NEW.sgst_total, 0, 3);
    END IF;
    IF COALESCE(NEW.igst_total,0) > 0 AND l_igst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_igst, NEW.igst_total, 0, 4);
    END IF;
    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, party_ledger, 0, NEW.total, 5);
    IF COALESCE(NEW.round_off,0) <> 0 AND l_round IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_round, CASE WHEN NEW.round_off < 0 THEN -NEW.round_off ELSE 0 END,
                              CASE WHEN NEW.round_off > 0 THEN NEW.round_off ELSE 0 END, 6);
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'posted' AND NEW.status = 'cancelled' THEN
    DELETE FROM public.vouchers WHERE source_bill_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_post_sales_voucher AFTER INSERT OR UPDATE ON public.sales_invoices
FOR EACH ROW EXECUTE FUNCTION public.post_sales_voucher();

CREATE TRIGGER trg_post_purchase_voucher AFTER INSERT OR UPDATE ON public.purchase_bills
FOR EACH ROW EXECUTE FUNCTION public.post_purchase_voucher();

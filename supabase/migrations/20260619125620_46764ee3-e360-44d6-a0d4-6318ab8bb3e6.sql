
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

-- Apply stock movement: adjust products.current_stock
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
      ELSE NEW.quantity -- adjustment can be signed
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

-- When a product is created with opening_stock > 0, seed an opening movement
CREATE OR REPLACE FUNCTION public.seed_product_opening()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.product_type = 'goods' AND COALESCE(NEW.opening_stock, 0) <> 0 THEN
    INSERT INTO public.stock_movements (company_id, product_id, movement_type, quantity, unit_cost, reference, created_by)
    VALUES (NEW.company_id, NEW.id, 'opening', NEW.opening_stock, COALESCE(NEW.purchase_price, 0), 'Opening stock', NEW.created_by);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER products_seed_opening
AFTER INSERT ON public.products
FOR EACH ROW EXECUTE FUNCTION public.seed_product_opening();

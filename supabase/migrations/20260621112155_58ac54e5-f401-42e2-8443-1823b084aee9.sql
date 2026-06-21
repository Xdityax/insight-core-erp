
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

-- ============ AUTO-NUMBERING ============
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

-- ============ AUTO STOCK MOVEMENTS ON POSTING ============
CREATE OR REPLACE FUNCTION public.sync_sales_invoice_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- draft/cancelled -> posted: create sale movements
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted')
     OR (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN
    INSERT INTO public.stock_movements (company_id, product_id, movement_type, quantity, unit_cost, reference, notes, created_by, movement_date)
    SELECT NEW.company_id, i.product_id, 'sale', i.quantity, i.rate, NEW.invoice_no, 'Sales Invoice ' || NEW.invoice_no, NEW.created_by, NEW.invoice_date
    FROM public.sales_invoice_items i
    JOIN public.products p ON p.id = i.product_id
    WHERE i.invoice_id = NEW.id AND p.product_type = 'goods';
  END IF;
  -- posted -> cancelled: remove the movements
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

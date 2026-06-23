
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
END $$;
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
END $$;
CREATE TRIGGER trg_seed_coa AFTER INSERT ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.seed_chart_of_accounts();

-- Backfill existing companies
DO $$ DECLARE c record; BEGIN
  FOR c IN SELECT id FROM public.companies WHERE deleted_at IS NULL LOOP
    IF NOT EXISTS (SELECT 1 FROM public.ledger_groups WHERE company_id = c.id) THEN
      PERFORM public.seed_chart_of_accounts() FROM (SELECT c.id AS id) AS NEW;
    END IF;
  END LOOP;
END $$;

-- ===== AUTO-CREATE PARTY LEDGERS =====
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
END $$;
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
END $$;
CREATE TRIGGER trg_supp_ledger AFTER INSERT ON public.suppliers
FOR EACH ROW EXECUTE FUNCTION public.create_supplier_ledger();

-- Backfill party ledgers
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

-- ===== AUTO-POST SALES VOUCHER =====
CREATE OR REPLACE FUNCTION public.post_sales_voucher()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid; party_ledger uuid;
  l_sales uuid; l_cgst uuid; l_sgst uuid; l_igst uuid; l_round uuid;
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted') OR
     (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN

    SELECT id INTO party_ledger FROM public.ledgers WHERE company_id = NEW.company_id AND customer_id = NEW.customer_id LIMIT 1;
    SELECT id INTO l_sales FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Sales' LIMIT 1;
    SELECT id INTO l_cgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Output CGST' LIMIT 1;
    SELECT id INTO l_sgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Output SGST' LIMIT 1;
    SELECT id INTO l_igst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Output IGST' LIMIT 1;
    SELECT id INTO l_round FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Round Off' LIMIT 1;

    IF party_ledger IS NULL OR l_sales IS NULL THEN RETURN NEW; END IF;

    INSERT INTO public.vouchers(company_id, voucher_type, voucher_date, narration, reference, total_amount, source_invoice_id, created_by)
    VALUES (NEW.company_id, 'sales', NEW.invoice_date, 'Auto: Sales Invoice ' || NEW.invoice_no, NEW.invoice_no, NEW.grand_total, NEW.id, NEW.created_by)
    RETURNING id INTO v_id;

    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, party_ledger, NEW.grand_total, 0, 1);

    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, l_sales, 0, NEW.taxable_amount, 2);

    IF COALESCE(NEW.cgst_amount,0) > 0 AND l_cgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_cgst, 0, NEW.cgst_amount, 3);
    END IF;
    IF COALESCE(NEW.sgst_amount,0) > 0 AND l_sgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_sgst, 0, NEW.sgst_amount, 4);
    END IF;
    IF COALESCE(NEW.igst_amount,0) > 0 AND l_igst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_igst, 0, NEW.igst_amount, 5);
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
CREATE TRIGGER trg_post_sales_voucher AFTER INSERT OR UPDATE ON public.sales_invoices
FOR EACH ROW EXECUTE FUNCTION public.post_sales_voucher();

-- ===== AUTO-POST PURCHASE VOUCHER =====
CREATE OR REPLACE FUNCTION public.post_purchase_voucher()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid; party_ledger uuid;
  l_purch uuid; l_cgst uuid; l_sgst uuid; l_igst uuid; l_round uuid;
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.status = 'posted') OR
     (TG_OP = 'UPDATE' AND NEW.status = 'posted' AND OLD.status <> 'posted') THEN

    SELECT id INTO party_ledger FROM public.ledgers WHERE company_id = NEW.company_id AND supplier_id = NEW.supplier_id LIMIT 1;
    SELECT id INTO l_purch FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Purchases' LIMIT 1;
    SELECT id INTO l_cgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Input CGST' LIMIT 1;
    SELECT id INTO l_sgst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Input SGST' LIMIT 1;
    SELECT id INTO l_igst FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Input IGST' LIMIT 1;
    SELECT id INTO l_round FROM public.ledgers WHERE company_id = NEW.company_id AND name = 'Round Off' LIMIT 1;

    IF party_ledger IS NULL OR l_purch IS NULL THEN RETURN NEW; END IF;

    INSERT INTO public.vouchers(company_id, voucher_type, voucher_date, narration, reference, total_amount, source_bill_id, created_by)
    VALUES (NEW.company_id, 'purchase', NEW.bill_date, 'Auto: Purchase Bill ' || NEW.bill_no, NEW.bill_no, NEW.grand_total, NEW.id, NEW.created_by)
    RETURNING id INTO v_id;

    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, l_purch, NEW.taxable_amount, 0, 1);

    IF COALESCE(NEW.cgst_amount,0) > 0 AND l_cgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_cgst, NEW.cgst_amount, 0, 2);
    END IF;
    IF COALESCE(NEW.sgst_amount,0) > 0 AND l_sgst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_sgst, NEW.sgst_amount, 0, 3);
    END IF;
    IF COALESCE(NEW.igst_amount,0) > 0 AND l_igst IS NOT NULL THEN
      INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
      VALUES (v_id, l_igst, NEW.igst_amount, 0, 4);
    END IF;

    INSERT INTO public.voucher_entries(voucher_id, ledger_id, debit, credit, line_no)
    VALUES (v_id, party_ledger, 0, NEW.grand_total, 5);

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
CREATE TRIGGER trg_post_purchase_voucher AFTER INSERT OR UPDATE ON public.purchase_bills
FOR EACH ROW EXECUTE FUNCTION public.post_purchase_voucher();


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
    -- fix: input taxes are DR not CR; correct lines:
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

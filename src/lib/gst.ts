// GST calculation helpers (India)

export function stateCodeFromGstin(gstin: string | null | undefined): string | null {
  if (!gstin || gstin.length < 2) return null;
  return gstin.slice(0, 2);
}

export interface LineInput {
  quantity: number;
  rate: number;
  discount_pct: number;
  gst_rate: number;
}

export interface LineComputed {
  taxable_amount: number;
  cgst: number;
  sgst: number;
  igst: number;
  line_total: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function computeLine(input: LineInput, interState: boolean): LineComputed {
  const gross = input.quantity * input.rate;
  const discount = gross * (input.discount_pct / 100);
  const taxable = r2(gross - discount);
  const tax = r2(taxable * (input.gst_rate / 100));
  let cgst = 0,
    sgst = 0,
    igst = 0;
  if (interState) {
    igst = tax;
  } else {
    cgst = r2(tax / 2);
    sgst = r2(tax - cgst);
  }
  const line_total = r2(taxable + cgst + sgst + igst);
  return { taxable_amount: taxable, cgst, sgst, igst, line_total };
}

export interface DocTotals {
  subtotal: number;
  discount_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  round_off: number;
  total: number;
}

export function computeTotals(lines: (LineInput & LineComputed)[]): DocTotals {
  let subtotal = 0,
    discount_total = 0,
    cgst_total = 0,
    sgst_total = 0,
    igst_total = 0,
    gross_total = 0;
  for (const l of lines) {
    const gross = l.quantity * l.rate;
    const disc = gross * (l.discount_pct / 100);
    subtotal += l.taxable_amount;
    discount_total += disc;
    cgst_total += l.cgst;
    sgst_total += l.sgst;
    igst_total += l.igst;
    gross_total += l.line_total;
  }
  const rounded = Math.round(gross_total);
  return {
    subtotal: r2(subtotal),
    discount_total: r2(discount_total),
    cgst_total: r2(cgst_total),
    sgst_total: r2(sgst_total),
    igst_total: r2(igst_total),
    round_off: r2(rounded - gross_total),
    total: r2(rounded),
  };
}

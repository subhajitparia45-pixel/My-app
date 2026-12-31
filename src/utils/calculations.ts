import type { GstMode, InvoiceLineItem, InvoiceTotals, Product } from '../types/billing';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function safeNum(value: number | string | undefined | null, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatINR(value: number, showSymbol = false): string {
  const rounded = round2(value);
  const formatted = rounded.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return showSymbol ? `₹${formatted}` : formatted;
}

export function formatNumber(value: number, decimals = 2): string {
  const n = safeNum(value, 0);
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatQty(value: number): string {
  const n = safeNum(value, 0);
  if (Number.isInteger(n)) return n.toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats YYYY-MM-DD -> 19-Nov-2026 */
export function formatInvoiceDate(dateStr: string): string {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const [, year, monthStr, day] = match;
  const m = Number(monthStr) - 1;
  const monthName = MONTHS[m] ?? monthStr;
  return `${day}-${monthName}-${year}`;
}

/** Formats ISO timestamp -> 19-Nov-2026 7:41:02PM */
export function formatPrintTimestamp(isoOrDate?: string | Date): string {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) return String(isoOrDate ?? '');
  const day = String(d.getDate()).padStart(2, '0');
  const month = MONTHS[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}${ampm}`;
}

export function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = String(d.getDate()).padStart(2, '0');
  const month = MONTHS[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function calculateLineItem(
  item: Omit<
    InvoiceLineItem,
    'qtyInLtr' | 'taxableValue' | 'cgstAmt' | 'sgstAmt' | 'igstAmt' | 'amount'
  > &
    Partial<Pick<InvoiceLineItem, 'discAmt' | 'discPercent'>>,
  gstMode: GstMode
): InvoiceLineItem {
  const qty = Math.max(0, safeNum(item.qty));
  const rate = Math.max(0, safeNum(item.rate));
  const ltrPerUom = Math.max(0, safeNum(item.ltrPerUom));
  const qtyInLtr = round2(qty * ltrPerUom);
  const gross = round2(qty * rate);

  let discPercent = Math.max(0, safeNum(item.discPercent));
  let discAmt = Math.max(0, safeNum(item.discAmt));

  if (item.discMode === 'percent') {
    discPercent = Math.min(100, discPercent);
    discAmt = round2((gross * discPercent) / 100);
  } else {
    discAmt = Math.min(gross, round2(discAmt));
    discPercent = gross > 0 ? round2((discAmt / gross) * 100) : 0;
  }

  const taxableValue = round2(Math.max(0, gross - discAmt));

  let cgstRate = Math.max(0, safeNum(item.cgstRate));
  let sgstRate = Math.max(0, safeNum(item.sgstRate));
  let igstRate = Math.max(0, safeNum(item.igstRate));

  let cgstAmt = 0;
  let sgstAmt = 0;
  let igstAmt = 0;

  if (gstMode === 'intra') {
    cgstAmt = round2((taxableValue * cgstRate) / 100);
    sgstAmt = round2((taxableValue * sgstRate) / 100);
    igstAmt = 0;
  } else {
    if (igstRate <= 0 && cgstRate + sgstRate > 0) {
      igstRate = round2(cgstRate + sgstRate);
    }
    igstAmt = round2((taxableValue * igstRate) / 100);
    cgstAmt = 0;
    sgstAmt = 0;
  }

  const amount = round2(taxableValue + cgstAmt + sgstAmt + igstAmt);

  return {
    ...item,
    qty,
    rate,
    ltrPerUom,
    qtyInLtr,
    discPercent,
    discAmt,
    taxableValue,
    cgstRate,
    cgstAmt,
    sgstRate,
    sgstAmt,
    igstRate,
    igstAmt,
    amount,
  };
}

export function createLineItemFromProduct(
  product: Product,
  qty: number,
  gstMode: GstMode
): InvoiceLineItem {
  const usePercent = product.defaultDiscPercent > 0 || product.defaultDiscAmt === 0;
  return calculateLineItem(
    {
      id: generateId('li'),
      productId: product.id,
      skuCode: product.skuCode,
      category: product.category,
      description: product.description,
      hsnCode: product.hsnCode,
      mrp: product.mrp,
      qty,
      rate: product.defaultRate,
      uom: product.uom,
      ltrPerUom: product.ltrPerUom,
      discMode: usePercent ? 'percent' : 'amount',
      discPercent: product.defaultDiscPercent,
      discAmt: product.defaultDiscAmt,
      cgstRate: product.cgstRate,
      sgstRate: product.sgstRate,
      igstRate: product.igstRate || round2(product.cgstRate + product.sgstRate),
    },
    gstMode
  );
}

export function calculateInvoiceTotals(
  items: InvoiceLineItem[],
  manualRoundOff: number | null
): InvoiceTotals {
  let totalQty = 0;
  let totalLtr = 0;
  let totalGross = 0;
  let totalDiscAmt = 0;
  let taxableAmt = 0;
  let cgstAmt = 0;
  let sgstAmt = 0;
  let igstAmt = 0;
  let totalAmount = 0;

  for (const item of items) {
    totalQty += safeNum(item.qty);
    totalLtr += safeNum(item.qtyInLtr);
    totalGross += round2(safeNum(item.qty) * safeNum(item.rate));
    totalDiscAmt += safeNum(item.discAmt);
    taxableAmt += safeNum(item.taxableValue);
    cgstAmt += safeNum(item.cgstAmt);
    sgstAmt += safeNum(item.sgstAmt);
    igstAmt += safeNum(item.igstAmt);
    totalAmount += safeNum(item.amount);
  }

  totalQty = round2(totalQty);
  totalLtr = round2(totalLtr);
  totalGross = round2(totalGross);
  totalDiscAmt = round2(totalDiscAmt);
  taxableAmt = round2(taxableAmt);
  cgstAmt = round2(cgstAmt);
  sgstAmt = round2(sgstAmt);
  igstAmt = round2(igstAmt);
  totalAmount = round2(totalAmount);

  const autoRoundOff = round2(Math.round(totalAmount) - totalAmount);
  const roundOff = manualRoundOff !== null ? round2(manualRoundOff) : autoRoundOff;
  const netPayableAmount = round2(totalAmount + roundOff);

  return {
    totalQty,
    totalLtr,
    totalGross,
    totalDiscAmt,
    taxableAmt,
    cgstAmt,
    sgstAmt,
    igstAmt,
    totalAmount,
    roundOff,
    netPayableAmount,
  };
}

const ONES = [
  '',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
];

const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o === 0 ? TENS[t] : `${TENS[t]}-${ONES[o]}`;
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} HUNDRED`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

/** Converts INR number into Indian numbering system words: e.g. RUPEES ONE LAKH THIRTY-EIGHT THOUSAND THREE HUNDRED SEVENTY-FOUR ONLY */
export function amountInWordsINR(amount: number): string {
  const absAmount = Math.abs(round2(amount));
  const rupees = Math.floor(absAmount);
  const paise = Math.round((absAmount - rupees) * 100);

  if (rupees === 0 && paise === 0) return 'RUPEES ZERO ONLY';

  const parts: string[] = [];
  let rem = rupees;

  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  if (crore > 0) {
    parts.push(`${crore > 99 ? amountPartToWords(crore) : twoDigitsToWords(crore)} CRORE`);
  }

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} ${lakh === 1 ? 'LAKH' : 'LAKHS'}`);
  }

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} THOUSAND`);
  }

  if (rem > 0) {
    parts.push(threeDigitsToWords(rem));
  }

  let result = `RUPEES ${parts.length > 0 ? parts.join(' ') : 'ZERO'}`;
  if (paise > 0) {
    result += ` AND ${twoDigitsToWords(paise)} PAISE`;
  }
  result += ' ONLY';
  return result;
}

function amountPartToWords(n: number): string {
  const parts: string[] = [];
  let rem = n;
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} LAKH`);
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} THOUSAND`);
  if (rem > 0) parts.push(threeDigitsToWords(rem));
  return parts.join(' ');
}

export function formatInvoiceNumber(prefix: string, seq: number): string {
  return `${prefix}${String(seq).padStart(5, '0')}`;
}

export function sortItemsByCategory<T extends { category: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.category.localeCompare(b.category));
}

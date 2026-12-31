import {
  buildSeedState,
  DEFAULT_RECEIVER,
  DEFAULT_SELLER,
  DEFAULT_SETTINGS,
  STORE_VERSION,
} from '../data/seedData';
import type { BillingStoreState, Invoice, Product, StockLedgerEntry } from '../types/billing';
import { generateId, safeNum } from './calculations';

const STORAGE_KEY = 'onkar_wholesale_billing_v1';

export function loadStoreState(): BillingStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = buildSeedState(true);
      saveStoreState(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<BillingStoreState>;
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.invoices)) {
      const seeded = buildSeedState(true);
      saveStoreState(seeded);
      return seeded;
    }
    return {
      version: parsed.version ?? STORE_VERSION,
      products: parsed.products,
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
      invoices: parsed.invoices,
      seller: { ...DEFAULT_SELLER, ...(parsed.seller ?? {}) },
      defaultReceiver: { ...DEFAULT_RECEIVER, ...(parsed.defaultReceiver ?? {}) },
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return buildSeedState(true);
  }
}

export function saveStoreState(state: BillingStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportFullBackupJSON(state: BillingStoreState): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'onkar-wholesale-billing',
      ...state,
    },
    null,
    2
  );
  triggerDownload(`wholesale-billing-backup-${stamp}.json`, payload, 'application/json');
}

export function parseBackupJSON(jsonText: string): BillingStoreState {
  const parsed = JSON.parse(jsonText) as Partial<BillingStoreState>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON structure.');
  }
  if (!Array.isArray(parsed.products) || !Array.isArray(parsed.invoices)) {
    throw new Error('Backup file must contain products and invoices arrays.');
  }
  return {
    version: STORE_VERSION,
    products: parsed.products,
    ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
    invoices: parsed.invoices,
    seller: { ...DEFAULT_SELLER, ...(parsed.seller ?? {}) },
    defaultReceiver: { ...DEFAULT_RECEIVER, ...(parsed.defaultReceiver ?? {}) },
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
  };
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportStockCSV(products: Product[]): void {
  const headers = [
    'SKU Code',
    'Category',
    'Description',
    'HSN Code',
    'MRP',
    'Opening Stock',
    'Current Stock',
    'UOM',
    'Ltr Per UOM',
    'Default Rate',
    'Default Disc %',
    'Default Disc Amt',
    'Tax Type',
    'CGST %',
    'SGST %',
    'IGST %',
    'Low Stock Threshold',
  ];
  const rows = products.map((p) =>
    [
      p.skuCode,
      p.category,
      p.description,
      p.hsnCode,
      p.mrp,
      p.openingStock,
      p.currentStock,
      p.uom,
      p.ltrPerUom,
      p.defaultRate,
      p.defaultDiscPercent,
      p.defaultDiscAmt,
      p.taxType,
      p.cgstRate,
      p.sgstRate,
      p.igstRate,
      p.lowStockThreshold,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    `stock-inventory-${stamp}.csv`,
    [headers.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8;'
  );
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseStockCSV(csvText: string): Product[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one product row.');
  }

  const now = new Date().toISOString();
  const imported: Product[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 5) continue;
    const skuCode = cols[0] || `SKU${i}`;
    const description = cols[2] || skuCode;
    const taxTypeRaw = (cols[12] || 'GST').toUpperCase();
    const currentStock = safeNum(cols[6], 0);
    const openingStock = safeNum(cols[5], currentStock);
    imported.push({
      id: generateId('prod'),
      skuCode,
      category: cols[1] || 'GENERAL',
      description,
      hsnCode: cols[3] || '21050000',
      mrp: safeNum(cols[4], 0),
      openingStock,
      currentStock,
      uom: cols[7] || 'Box',
      ltrPerUom: safeNum(cols[8], 0),
      defaultRate: safeNum(cols[9], 0),
      defaultDiscPercent: safeNum(cols[10], 0),
      defaultDiscAmt: safeNum(cols[11], 0),
      taxType: taxTypeRaw === 'IGST' ? 'IGST' : 'GST',
      cgstRate: safeNum(cols[13], 2.5),
      sgstRate: safeNum(cols[14], 2.5),
      igstRate: safeNum(cols[15], 5),
      lowStockThreshold: safeNum(cols[16], 10),
      updatedAt: now,
    });
  }

  if (imported.length === 0) {
    throw new Error('No valid product rows found in CSV.');
  }
  return imported;
}

export function exportLedgerCSV(ledger: StockLedgerEntry[]): void {
  const headers = [
    'Timestamp',
    'SKU Code',
    'Description',
    'Movement Type',
    'Ref Invoice No',
    'Previous Stock',
    'Change Qty',
    'Remaining Stock',
    'UOM',
    'Note',
  ];
  const rows = ledger.map((e) =>
    [
      e.timestamp,
      e.skuCode,
      e.productDescription,
      e.type,
      e.referenceInvoiceNo ?? '',
      e.previousStock,
      e.changeQty,
      e.remainingStock,
      e.uom,
      e.note,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    `stock-ledger-${stamp}.csv`,
    [headers.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8;'
  );
}

export function exportInvoicesCSV(invoices: Invoice[]): void {
  const headers = [
    'Invoice No',
    'Invoice Date',
    'Status',
    'Billed To',
    'Sub-Dist Code',
    'GSTIN',
    'GST Mode',
    'Total Qty',
    'Total Ltr',
    'Total Disc Amt',
    'Taxable Amt',
    'CGST Amt',
    'SGST Amt',
    'IGST Amt',
    'Round Off',
    'Net Payable Amt',
  ];
  const rows = invoices.map((inv) =>
    [
      inv.meta.invoiceNo,
      inv.meta.invoiceDate,
      inv.status,
      inv.billedTo.name,
      inv.billedTo.subDistCode,
      inv.billedTo.gstin,
      inv.gstMode === 'intra' ? 'CGST+SGST' : 'IGST',
      inv.totals.totalQty,
      inv.totals.totalLtr,
      inv.totals.totalDiscAmt,
      inv.totals.taxableAmt,
      inv.totals.cgstAmt,
      inv.totals.sgstAmt,
      inv.totals.igstAmt,
      inv.totals.roundOff,
      inv.totals.netPayableAmount,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    `invoices-history-${stamp}.csv`,
    [headers.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8;'
  );
}

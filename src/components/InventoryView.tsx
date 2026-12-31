import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  PackagePlus,
  History,
  Package,
  RotateCcw,
  Eraser,
  Download,
  X,
} from 'lucide-react';
import type { LedgerMovementType, Product, StockLedgerEntry } from '../types/billing';
import {
  formatINR,
  formatNumber,
  formatQty,
  formatShortDateTime,
  round2,
  safeNum,
} from '../utils/calculations';
import { exportLedgerCSV, exportStockCSV } from '../utils/storage';

interface InventoryViewProps {
  products: Product[];
  ledger: StockLedgerEntry[];
  globalLowStockThreshold: number;
  autoOpenAddModal?: boolean;
  onClearAutoOpen?: () => void;
  onSaveProduct: (product: Omit<Product, 'id' | 'updatedAt'>, editingId?: string) => void;
  onDeleteProduct: (product: Product) => void;
  onAdjustStock: (
    productId: string,
    mode: 'stock_in' | 'set_exact',
    value: number,
    note: string
  ) => void;
  onRequestResetSample: () => void;
  onRequestClearAll: () => void;
}

const UOM_OPTIONS = ['Box', 'Pcs', 'Case', 'Crate', 'Tub', 'Pack'];

const MOVEMENT_LABELS: Record<LedgerMovementType, string> = {
  opening: 'Opening Stock',
  stock_in: 'Stock In',
  invoice_out: 'Invoice Deduction',
  edit_adjust: 'Edit Adjustment',
  invoice_cancel_restore: 'Cancel Restore',
  invoice_edit_restore: 'Edit Restore',
};

interface ProductFormState {
  skuCode: string;
  category: string;
  description: string;
  hsnCode: string;
  mrp: string;
  openingStock: string;
  currentStock: string;
  uom: string;
  ltrPerUom: string;
  defaultRate: string;
  defaultDiscPercent: string;
  defaultDiscAmt: string;
  taxType: 'GST' | 'IGST';
  cgstRate: string;
  sgstRate: string;
  igstRate: string;
  lowStockThreshold: string;
}

function emptyForm(threshold: number): ProductFormState {
  return {
    skuCode: '',
    category: '',
    description: '',
    hsnCode: '21050000',
    mrp: '',
    openingStock: '0',
    currentStock: '0',
    uom: 'Box',
    ltrPerUom: '1.00',
    defaultRate: '',
    defaultDiscPercent: '10',
    defaultDiscAmt: '0',
    taxType: 'GST',
    cgstRate: '2.5',
    sgstRate: '2.5',
    igstRate: '5',
    lowStockThreshold: String(threshold),
  };
}

function productToForm(p: Product): ProductFormState {
  return {
    skuCode: p.skuCode,
    category: p.category,
    description: p.description,
    hsnCode: p.hsnCode,
    mrp: String(p.mrp),
    openingStock: String(p.openingStock),
    currentStock: String(p.currentStock),
    uom: p.uom,
    ltrPerUom: String(p.ltrPerUom),
    defaultRate: String(p.defaultRate),
    defaultDiscPercent: String(p.defaultDiscPercent),
    defaultDiscAmt: String(p.defaultDiscAmt),
    taxType: p.taxType,
    cgstRate: String(p.cgstRate),
    sgstRate: String(p.sgstRate),
    igstRate: String(p.igstRate),
    lowStockThreshold: String(p.lowStockThreshold),
  };
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  ledger,
  globalLowStockThreshold,
  autoOpenAddModal = false,
  onClearAutoOpen,
  onSaveProduct,
  onDeleteProduct,
  onAdjustStock,
  onRequestResetSample,
  onRequestClearAll,
}) => {
  const [subTab, setSubTab] = useState<'stock' | 'ledger'>('stock');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState<ProductFormState>(() => emptyForm(globalLowStockThreshold));
  const [formError, setFormError] = useState('');

  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustMode, setAdjustMode] = useState<'stock_in' | 'set_exact'>('stock_in');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustNote, setAdjustNote] = useState('');

  React.useEffect(() => {
    if (autoOpenAddModal) {
      setEditingId(undefined);
      setForm(emptyForm(globalLowStockThreshold));
      setFormError('');
      setModalOpen(true);
      onClearAutoOpen?.();
    }
  }, [autoOpenAddModal, globalLowStockThreshold, onClearAutoOpen]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      const limit = p.lowStockThreshold ?? globalLowStockThreshold;
      if (stockFilter === 'low' && !(p.currentStock > 0 && p.currentStock <= limit)) return false;
      if (stockFilter === 'out' && p.currentStock > 0) return false;
      if (!q) return true;
      return (
        p.skuCode.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.hsnCode.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter, stockFilter, globalLowStockThreshold]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledger.filter((entry) => {
      if (ledgerTypeFilter !== 'ALL' && entry.type !== ledgerTypeFilter) return false;
      if (!q) return true;
      return (
        entry.skuCode.toLowerCase().includes(q) ||
        entry.productDescription.toLowerCase().includes(q) ||
        (entry.referenceInvoiceNo ?? '').toLowerCase().includes(q) ||
        entry.note.toLowerCase().includes(q)
      );
    });
  }, [ledger, ledgerSearch, ledgerTypeFilter]);

  const totalFilteredBoxes = useMemo(
    () => round2(filteredProducts.reduce((s, p) => s + p.currentStock, 0)),
    [filteredProducts]
  );
  const totalFilteredLtr = useMemo(
    () => round2(filteredProducts.reduce((s, p) => s + p.currentStock * p.ltrPerUom, 0)),
    [filteredProducts]
  );

  function openAddModal() {
    setEditingId(undefined);
    setForm(emptyForm(globalLowStockThreshold));
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(product: Product) {
    setEditingId(product.id);
    setForm(productToForm(product));
    setFormError('');
    setModalOpen(true);
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const skuCode = form.skuCode.trim();
    const description = form.description.trim();
    const category = form.category.trim() || 'GENERAL';

    if (!skuCode) {
      setFormError('SKU Code is required.');
      return;
    }
    if (!description) {
      setFormError('Description of Goods is required.');
      return;
    }
    const duplicate = products.find(
      (p) => p.skuCode.toLowerCase() === skuCode.toLowerCase() && p.id !== editingId
    );
    if (duplicate) {
      setFormError(`SKU Code "${skuCode}" already exists.`);
      return;
    }

    const cgst = Math.max(0, safeNum(form.cgstRate, 0));
    const sgst = Math.max(0, safeNum(form.sgstRate, 0));
    const igst = Math.max(0, safeNum(form.igstRate, round2(cgst + sgst)));

    onSaveProduct(
      {
        skuCode,
        category,
        description,
        hsnCode: form.hsnCode.trim() || '21050000',
        mrp: Math.max(0, safeNum(form.mrp, 0)),
        openingStock: safeNum(form.openingStock, 0),
        currentStock: editingId ? safeNum(form.currentStock, 0) : safeNum(form.openingStock, 0),
        uom: form.uom.trim() || 'Box',
        ltrPerUom: Math.max(0, safeNum(form.ltrPerUom, 0)),
        defaultRate: Math.max(0, safeNum(form.defaultRate, 0)),
        defaultDiscPercent: Math.max(0, Math.min(100, safeNum(form.defaultDiscPercent, 0))),
        defaultDiscAmt: Math.max(0, safeNum(form.defaultDiscAmt, 0)),
        taxType: form.taxType,
        cgstRate: cgst,
        sgstRate: sgst,
        igstRate: igst,
        lowStockThreshold: Math.max(0, safeNum(form.lowStockThreshold, globalLowStockThreshold)),
      },
      editingId
    );
    setModalOpen(false);
  }

  function handleAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    const val = safeNum(adjustQty, NaN);
    if (Number.isNaN(val)) return;
    if (adjustMode === 'stock_in' && val === 0) return;
    onAdjustStock(
      adjustTarget.id,
      adjustMode,
      val,
      adjustNote.trim() || (adjustMode === 'stock_in' ? 'Manual stock restock' : 'Manual stock count adjustment')
    );
    setAdjustTarget(null);
    setAdjustQty('');
    setAdjustNote('');
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Stock &amp; Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage SKUs, GST rates, volume per box, and stock movement ledger · স্টক সেকশন
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRequestResetSample}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to PDF Sample Stock
          </button>
          <button
            type="button"
            onClick={onRequestClearAll}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear All &amp; Start Fresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'stock'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Products Stock ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ledger')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'ledger'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Stock Ledger ({ledger.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            subTab === 'stock' ? exportStockCSV(products) : exportLedgerCSV(ledger)
          }
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export {subTab === 'stock' ? 'Stock' : 'Ledger'} CSV
        </button>
      </div>

      {subTab === 'stock' ? (
        <div className="rounded-lg border border-slate-200 bg-white">
          {/* Filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU, description, HSN..."
                  className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                aria-label="Filter by category"
              >
                <option value="ALL">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                {(['all', 'low', 'out'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStockFilter(status)}
                    className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      stockFilter === status
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status === 'all' ? 'All' : status === 'low' ? 'Low Stock' : 'Out'}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {filteredProducts.length} SKUs · {formatQty(totalFilteredBoxes)} Box ·{' '}
              {formatNumber(totalFilteredLtr, 2)} Ltr
            </div>
          </div>

          {/* Table */}
          {filteredProducts.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-slate-600">
                {products.length === 0
                  ? 'No stock items added yet. Add a product or restore the PDF sample catalog.'
                  : 'No products match the current search or filter.'}
              </p>
              {products.length === 0 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add First Product
                  </button>
                  <button
                    type="button"
                    onClick={onRequestResetSample}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Load PDF Sample Stock
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-600">
                    <th className="px-4 py-2.5 whitespace-nowrap">SKU Code</th>
                    <th className="px-3 py-2.5 min-w-[260px]">Description / Category</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">HSN</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">MRP (₹)</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Rate (₹)</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Disc</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Tax</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Ltr/UOM</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Stock Qty</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Ltr</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => {
                    const limit = product.lowStockThreshold ?? globalLowStockThreshold;
                    const isOut = product.currentStock <= 0;
                    const isLow = product.currentStock > 0 && product.currentStock <= limit;
                    const totalLtr = round2(product.currentStock * product.ltrPerUom);

                    return (
                      <tr
                        key={product.id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-4 py-2.5 font-mono text-slate-800 whitespace-nowrap">
                          {product.skuCode}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900 leading-snug">
                            {product.description}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {product.category}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                          {product.hsnCode}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatINR(product.mrp)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900 font-medium whitespace-nowrap">
                          {formatINR(product.defaultRate)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {product.defaultDiscPercent > 0
                            ? `${product.defaultDiscPercent}%`
                            : product.defaultDiscAmt > 0
                              ? `₹${formatINR(product.defaultDiscAmt)}`
                              : '0%'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {product.taxType === 'IGST'
                            ? `IGST ${product.igstRate}%`
                            : `${product.cgstRate}+${product.sgstRate}%`}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatNumber(product.ltrPerUom, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              isOut
                                ? 'text-red-700'
                                : isLow
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                            }`}
                          >
                            {formatQty(product.currentStock)} {product.uom}
                          </span>
                          {(isOut || isLow) && (
                            <div
                              className={`text-[10px] font-medium ${
                                isOut ? 'text-red-600' : 'text-amber-600'
                              }`}
                            >
                              {isOut ? 'Out' : 'Low'}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatNumber(totalLtr, 2)}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(product);
                                setAdjustMode('stock_in');
                                setAdjustQty('');
                                setAdjustNote('');
                              }}
                              className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 transition-colors"
                              title="Stock In / Adjust Quantity"
                              aria-label={`Adjust stock for ${product.skuCode}`}
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700 transition-colors"
                              title="Edit product"
                              aria-label={`Edit ${product.skuCode}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(product)}
                              className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                              title="Delete product"
                              aria-label={`Delete ${product.skuCode}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Stock Ledger Tab */
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search SKU, invoice no., note..."
                  className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <select
                value={ledgerTypeFilter}
                onChange={(e) => setLedgerTypeFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                aria-label="Filter ledger by movement type"
              >
                <option value="ALL">All Movements</option>
                <option value="opening">Opening Stock</option>
                <option value="stock_in">Stock In</option>
                <option value="invoice_out">Invoice Deduction</option>
                <option value="edit_adjust">Edit Adjustment</option>
                <option value="invoice_cancel_restore">Cancel Restore</option>
                <option value="invoice_edit_restore">Edit Restore</option>
              </select>
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              {filteredLedger.length} entries
            </div>
          </div>

          {filteredLedger.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No stock ledger entries match your filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-600">
                    <th className="px-4 py-2.5 whitespace-nowrap">Timestamp</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Movement</th>
                    <th className="px-3 py-2.5 min-w-[220px]">Product</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Ref Invoice</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Previous</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Change</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Remaining</th>
                    <th className="px-4 py-2.5 min-w-[180px]">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLedger.map((entry) => {
                    const isPositive = entry.changeQty > 0;
                    const isNegative = entry.changeQty < 0;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600 tabular-nums">
                          {formatShortDateTime(entry.timestamp)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap font-medium text-slate-800">
                          {MOVEMENT_LABELS[entry.type]}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="max-w-[280px] truncate text-slate-900">
                            {entry.productDescription}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {entry.skuCode}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                          {entry.referenceInvoiceNo || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatQty(entry.previousStock)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            isPositive
                              ? 'text-emerald-700'
                              : isNegative
                                ? 'text-red-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {isPositive ? `+${formatQty(entry.changeQty)}` : formatQty(entry.changeQty)}{' '}
                          {entry.uom}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                          {formatQty(entry.remainingStock)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 max-w-[240px] truncate">
                          {entry.note}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Stock Product' : 'Add New Stock Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleFormSubmit} className="space-y-4 p-6">
              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    SKU Code <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.skuCode}
                    onChange={(e) => setForm({ ...form, skuCode: e.target.value })}
                    placeholder="e.g. 40000561"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Category / Sub-header
                  </label>
                  <input
                    type="text"
                    list="category-suggestions"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="e.g. BAR_BOSSBAR"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                  <datalist id="category-suggestions">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Description of Goods <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. BOSSBAR_JAMUN [CANDIES-55ML] [12PCS] [40000561]"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">HSN Code</label>
                  <input
                    type="text"
                    value={form.hsnCode}
                    onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">MRP (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.mrp}
                    onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Default Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.defaultRate}
                    onChange={(e) => setForm({ ...form, defaultRate: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">UOM</label>
                  <select
                    value={form.uom}
                    onChange={(e) => setForm({ ...form, uom: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  >
                    {UOM_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {editingId ? 'Current Stock Qty' : 'Opening Stock Qty'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingId ? form.currentStock : form.openingStock}
                    onChange={(e) =>
                      editingId
                        ? setForm({ ...form, currentStock: e.target.value })
                        : setForm({ ...form, openingStock: e.target.value, currentStock: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Volume / UOM (Ltr)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.ltrPerUom}
                    onChange={(e) => setForm({ ...form, ltrPerUom: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Disc %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.defaultDiscPercent}
                    onChange={(e) =>
                      setForm({ ...form, defaultDiscPercent: e.target.value, defaultDiscAmt: '0' })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Low Stock Alert ≤
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-t border-slate-100 pt-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tax Type</label>
                  <select
                    value={form.taxType}
                    onChange={(e) =>
                      setForm({ ...form, taxType: e.target.value as 'GST' | 'IGST' })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  >
                    <option value="GST">CGST + SGST</option>
                    <option value="IGST">IGST</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">CGST %</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={form.cgstRate}
                    onChange={(e) => {
                      const val = e.target.value;
                      const sum = round2(safeNum(val) + safeNum(form.sgstRate));
                      setForm({ ...form, cgstRate: val, igstRate: String(sum) });
                    }}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">SGST %</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={form.sgstRate}
                    onChange={(e) => {
                      const val = e.target.value;
                      const sum = round2(safeNum(form.cgstRate) + safeNum(val));
                      setForm({ ...form, sgstRate: val, igstRate: String(sum) });
                    }}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">IGST %</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={form.igstRate}
                    onChange={(e) => setForm({ ...form, igstRate: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  {editingId ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Stock Adjustment Modal */}
      {adjustTarget && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Adjust Stock Quantity</h3>
                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                  {adjustTarget.description} · Available:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatQty(adjustTarget.currentStock)} {adjustTarget.uom}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-4">
              <div className="inline-flex w-full rounded-md bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setAdjustMode('stock_in')}
                  className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                    adjustMode === 'stock_in'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Add Stock In (+)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustMode('set_exact')}
                  className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                    adjustMode === 'set_exact'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Set Exact Count
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {adjustMode === 'stock_in'
                    ? `Quantity to Add / Deduct (${adjustTarget.uom})`
                    : `New Exact Stock Qty (${adjustTarget.uom})`}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  placeholder={adjustMode === 'stock_in' ? 'e.g. 24 or -2' : String(adjustTarget.currentStock)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  required
                />
                {adjustQty !== '' && !Number.isNaN(Number(adjustQty)) && (
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Resulting stock:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {formatQty(
                        adjustMode === 'stock_in'
                          ? round2(adjustTarget.currentStock + safeNum(adjustQty))
                          : round2(safeNum(adjustQty))
                      )}{' '}
                      {adjustTarget.uom}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Reason / Note</label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g. Factory dispatch received, damaged boxes..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

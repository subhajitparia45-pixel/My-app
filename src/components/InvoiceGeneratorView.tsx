import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Printer,
  Check,
  Search,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  GstMode,
  Invoice,
  InvoiceLineItem,
  InvoiceMeta,
  PartyInfo,
  Product,
  SellerProfile,
} from '../types/billing';
import {
  amountInWordsINR,
  calculateInvoiceTotals,
  calculateLineItem,
  createLineItemFromProduct,
  formatINR,
  formatInvoiceNumber,
  formatNumber,
  formatPrintTimestamp,
  formatQty,
  generateId,
  round2,
  safeNum,
  sortItemsByCategory,
  todayIsoDate,
} from '../utils/calculations';

interface InvoiceGeneratorViewProps {
  products: Product[];
  seller: SellerProfile;
  defaultReceiver: PartyInfo;
  settings: AppSettings;
  editingInvoice: Invoice | null;
  onSaveSeller: (seller: SellerProfile) => void;
  onSaveInvoice: (invoice: Invoice, isEdit: boolean, downloadPdf: boolean) => void;
  onCancelEdit: () => void;
}

function buildInitialMeta(settings: AppSettings, editingInvoice: Invoice | null): InvoiceMeta {
  if (editingInvoice) return { ...editingInvoice.meta };
  return {
    invoiceNo: formatInvoiceNumber(settings.invoicePrefix, settings.nextInvoiceSeq),
    invoiceDate: todayIsoDate(),
    reverseCharge: 'NO',
    vehicleNo: '',
    driverName: '',
    salesPersonName: '',
    route: '',
    remarks: '',
    deliveryDate: '',
    termsAndConditions: 'Cash Only',
    outstandingAmount: 0,
    outstandingAsOn: todayIsoDate(),
    eAndOE: 'E & O E.',
  };
}

export const InvoiceGeneratorView: React.FC<InvoiceGeneratorViewProps> = ({
  products,
  seller,
  defaultReceiver,
  settings,
  editingInvoice,
  onSaveSeller,
  onSaveInvoice,
  onCancelEdit,
}) => {
  const isRealEdit = Boolean(editingInvoice && editingInvoice.id);
  const [sellerExpanded, setSellerExpanded] = useState(false);
  const [localSeller, setLocalSeller] = useState<SellerProfile>(() =>
    editingInvoice ? { ...editingInvoice.seller } : { ...seller }
  );
  const [meta, setMeta] = useState<InvoiceMeta>(() => buildInitialMeta(settings, editingInvoice));
  const [gstMode, setGstMode] = useState<GstMode>(() =>
    editingInvoice ? editingInvoice.gstMode : settings.defaultGstMode
  );
  const [billedTo, setBilledTo] = useState<PartyInfo>(() =>
    editingInvoice ? { ...editingInvoice.billedTo } : { ...defaultReceiver }
  );
  const [shippedTo, setShippedTo] = useState<PartyInfo>(() =>
    editingInvoice ? { ...editingInvoice.shippedTo } : { ...defaultReceiver }
  );
  const [sameAsBilledTo, setSameAsBilledTo] = useState<boolean>(() =>
    editingInvoice ? editingInvoice.sameAsBilledTo : true
  );
  const [items, setItems] = useState<InvoiceLineItem[]>(() =>
    editingInvoice ? editingInvoice.items.map((item) => ({ ...item })) : []
  );
  const [manualRoundOffEnabled, setManualRoundOffEnabled] = useState<boolean>(
    () => editingInvoice !== null && editingInvoice.manualRoundOff !== null
  );
  const [manualRoundOffValue, setManualRoundOffValue] = useState<string>(() =>
    editingInvoice && editingInvoice.manualRoundOff !== null
      ? String(editingInvoice.manualRoundOff)
      : '0'
  );
  const [allowNegativeStock, setAllowNegativeStock] = useState<boolean>(
    settings.allowNegativeStockDefault
  );
  const [productPickerQuery, setProductPickerQuery] = useState('');
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [sortByCategoryOnSave, setSortByCategoryOnSave] = useState(true);
  const [autoDownloadPdf, setAutoDownloadPdf] = useState(true);
  const [formError, setFormError] = useState('');
  const errorBannerRef = React.useRef<HTMLDivElement | null>(null);

  // Reset form when switching between New Invoice and Editing Invoice
  React.useEffect(() => {
    setLocalSeller(editingInvoice ? { ...editingInvoice.seller } : { ...seller });
    setMeta(buildInitialMeta(settings, editingInvoice));
    setGstMode(editingInvoice ? editingInvoice.gstMode : settings.defaultGstMode);
    setBilledTo(editingInvoice ? { ...editingInvoice.billedTo } : { ...defaultReceiver });
    setShippedTo(editingInvoice ? { ...editingInvoice.shippedTo } : { ...defaultReceiver });
    setSameAsBilledTo(editingInvoice ? editingInvoice.sameAsBilledTo : true);
    setItems(editingInvoice ? editingInvoice.items.map((item) => ({ ...item })) : []);
    setManualRoundOffEnabled(editingInvoice !== null && editingInvoice.manualRoundOff !== null);
    setManualRoundOffValue(
      editingInvoice && editingInvoice.manualRoundOff !== null
        ? String(editingInvoice.manualRoundOff)
        : '0'
    );
    setFormError('');
  }, [editingInvoice?.id]);

  // Map of original billed qty per product when editing an existing active invoice
  const originalQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    if (isRealEdit && editingInvoice && editingInvoice.status === 'active') {
      for (const line of editingInvoice.items) {
        map.set(line.productId, round2((map.get(line.productId) ?? 0) + line.qty));
      }
    }
    return map;
  }, [editingInvoice, isRealEdit]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const filteredCatalog = useMemo(() => {
    const q = productPickerQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!q) return true;
        return (
          p.skuCode.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [products, productPickerQuery]);

  // Available stock for a product accounting for editing restoration
  function getAvailableForProduct(productId: string): number {
    const prod = productMap.get(productId);
    if (!prod) return 0;
    return round2(prod.currentStock + (originalQtyMap.get(productId) ?? 0));
  }

  // Total billed qty in current draft per product
  const draftQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.productId, round2((map.get(item.productId) ?? 0) + safeNum(item.qty)));
    }
    return map;
  }, [items]);

  const stockViolations = useMemo(() => {
    const violations: Array<{ description: string; available: number; requested: number; uom: string }> = [];
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.productId)) continue;
      seen.add(item.productId);
      const prod = productMap.get(item.productId);
      if (!prod) continue;
      const available = getAvailableForProduct(item.productId);
      const requested = draftQtyByProduct.get(item.productId) ?? 0;
      if (requested > available) {
        violations.push({
          description: item.description,
          available,
          requested,
          uom: item.uom,
        });
      }
    }
    return violations;
  }, [items, productMap, draftQtyByProduct, originalQtyMap]);

  const manualRoundOffNum = manualRoundOffEnabled ? safeNum(manualRoundOffValue, 0) : null;
  const totals = useMemo(
    () => calculateInvoiceTotals(items, manualRoundOffNum),
    [items, manualRoundOffNum]
  );
  const amountInWords = useMemo(
    () => amountInWordsINR(totals.netPayableAmount),
    [totals.netPayableAmount]
  );

  function handleGstModeChange(nextMode: GstMode) {
    setGstMode(nextMode);
    setItems((prev) => prev.map((item) => calculateLineItem(item, nextMode)));
  }

  function handleAddProductLine(product: Product) {
    const existingIndex = items.findIndex((i) => i.productId === product.id);
    if (existingIndex >= 0) {
      setItems((prev) =>
        prev.map((item, idx) =>
          idx === existingIndex
            ? calculateLineItem({ ...item, qty: round2(item.qty + 1) }, gstMode)
            : item
        )
      );
    } else {
      const avail = getAvailableForProduct(product.id);
      const initialQty = avail >= 1 || allowNegativeStock ? 1 : 0;
      const newLine = createLineItemFromProduct(product, initialQty, gstMode);
      setItems((prev) => [...prev, newLine]);
    }
    setProductPickerOpen(false);
    setProductPickerQuery('');
    setFormError('');
  }

  function handleUpdateLine(
    lineId: string,
    patch: Partial<InvoiceLineItem>
  ) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== lineId) return item;
        const merged = { ...item, ...patch };
        return calculateLineItem(merged, gstMode);
      })
    );
  }

  function handleRemoveLine(lineId: string) {
    setItems((prev) => prev.filter((i) => i.id !== lineId));
  }

  function handleSaveDefaultSeller() {
    onSaveSeller(localSeller);
  }

  function showError(message: string) {
    setFormError(message);
    window.requestAnimationFrame(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (!meta.invoiceNo.trim()) {
      showError('Invoice No. is required.');
      return;
    }
    if (!billedTo.name.trim()) {
      showError('Receiver (Billed to) Name is required.');
      return;
    }
    if (items.length === 0) {
      showError('Add at least one product line item before generating the Tax Invoice.');
      return;
    }
    const zeroQty = items.find((i) => i.qty <= 0);
    if (zeroQty) {
      showError(`Quantity must be greater than 0 for "${zeroQty.description}".`);
      return;
    }
    if (!allowNegativeStock && stockViolations.length > 0) {
      const first = stockViolations[0];
      showError(
        `Insufficient stock for "${first.description}" (Available: ${formatQty(first.available)} ${first.uom}, Billed: ${formatQty(first.requested)} ${first.uom}). Enable "Allow Negative Stock Override" to proceed.`
      );
      return;
    }

    const finalItems = sortByCategoryOnSave ? sortItemsByCategory(items) : items;
    const finalTotals = calculateInvoiceTotals(finalItems, manualRoundOffNum);
    const nowIso = new Date().toISOString();

    const invoice: Invoice = {
      id: isRealEdit && editingInvoice ? editingInvoice.id : generateId('inv'),
      status: 'active',
      createdAt: isRealEdit && editingInvoice ? editingInvoice.createdAt : nowIso,
      updatedAt: nowIso,
      printedAt: formatPrintTimestamp(nowIso),
      gstMode,
      seller: { ...localSeller },
      meta: { ...meta, invoiceNo: meta.invoiceNo.trim() },
      billedTo: { ...billedTo },
      shippedTo: sameAsBilledTo ? { ...billedTo } : { ...shippedTo },
      sameAsBilledTo,
      items: finalItems,
      totals: finalTotals,
      manualRoundOff: manualRoundOffNum,
      amountInWords: amountInWordsINR(finalTotals.netPayableAmount),
    };

    onSaveInvoice(invoice, isRealEdit, autoDownloadPdf);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {isRealEdit && editingInvoice
              ? `Edit Invoice · ${editingInvoice.meta.invoiceNo}`
              : 'Bill / Invoice Generator'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create GST tax invoices with live stock deduction and A4 print preview · বিল জেনারেট
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {editingInvoice && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel Edit
            </button>
          )}
          <div className="inline-flex items-center rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => handleGstModeChange('intra')}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                gstMode === 'intra'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              CGST + SGST
            </button>
            <button
              type="button"
              onClick={() => handleGstModeChange('inter')}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                gstMode === 'inter'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              IGST (Inter-state)
            </button>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <Printer className="h-4 w-4" />
            {isRealEdit ? 'Update & View Invoice' : 'Save & Generate Bill'}
          </button>
        </div>
      </div>

      {formError && (
        <div
          ref={errorBannerRef}
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <p className="text-xs leading-relaxed font-medium">{formError}</p>
        </div>
      )}

      {/* Collapsible Seller / Distributor Details */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setSellerExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50 transition-colors rounded-lg"
        >
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-900">
              Seller / Distributor Details
            </span>
            <span className="ml-2 text-xs text-slate-500">
              · {localSeller.companyName} · GSTIN: <span className="font-mono">{localSeller.gstin}</span>
              {localSeller.brandTag ? ` · ${localSeller.brandTag}` : ''}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
            {sellerExpanded ? 'Hide' : 'Edit'}
            {sellerExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        {sellerExpanded && (
          <div className="border-t border-slate-200 p-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Company Name</label>
                <input
                  type="text"
                  value={localSeller.companyName}
                  onChange={(e) => setLocalSeller({ ...localSeller, companyName: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Brand Tag</label>
                <input
                  type="text"
                  value={localSeller.brandTag}
                  onChange={(e) => setLocalSeller({ ...localSeller, brandTag: e.target.value })}
                  placeholder="e.g. HOCCO"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Jurisdiction City</label>
                <input
                  type="text"
                  value={localSeller.jurisdiction}
                  onChange={(e) => setLocalSeller({ ...localSeller, jurisdiction: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Address Line 1</label>
                <input
                  type="text"
                  value={localSeller.addressLine1}
                  onChange={(e) => setLocalSeller({ ...localSeller, addressLine1: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Address Line 2</label>
                <input
                  type="text"
                  value={localSeller.addressLine2}
                  onChange={(e) => setLocalSeller({ ...localSeller, addressLine2: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Phone</label>
                <input
                  type="text"
                  value={localSeller.phone}
                  onChange={(e) => setLocalSeller({ ...localSeller, phone: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={localSeller.email}
                  onChange={(e) => setLocalSeller({ ...localSeller, email: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">GSTIN</label>
                <input
                  type="text"
                  value={localSeller.gstin}
                  onChange={(e) => setLocalSeller({ ...localSeller, gstin: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">PAN No.</label>
                <input
                  type="text"
                  value={localSeller.pan}
                  onChange={(e) => setLocalSeller({ ...localSeller, pan: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">FSSAI Lic No.</label>
                <input
                  type="text"
                  value={localSeller.fssaiLicNo}
                  onChange={(e) => setLocalSeller({ ...localSeller, fssaiLicNo: e.target.value })}
                  placeholder="Enter FSSAI license number"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 flex items-end justify-end">
                <button
                  type="button"
                  onClick={handleSaveDefaultSeller}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Save as Default Seller Profile
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Invoice Metadata */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Invoice Metadata</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Invoice No. <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={meta.invoiceNo}
              onChange={(e) => setMeta({ ...meta, invoiceNo: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs font-medium focus:border-blue-600 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Invoice Date</label>
            <input
              type="date"
              value={meta.invoiceDate}
              onChange={(e) => setMeta({ ...meta, invoiceDate: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Reverse Charge</label>
            <select
              value={meta.reverseCharge}
              onChange={(e) =>
                setMeta({ ...meta, reverseCharge: e.target.value as 'NO' | 'YES' })
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="NO">NO</option>
              <option value="YES">YES</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Delivery Date</label>
            <input
              type="date"
              value={meta.deliveryDate}
              onChange={(e) => setMeta({ ...meta, deliveryDate: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Vehicle No.</label>
            <input
              type="text"
              value={meta.vehicleNo}
              onChange={(e) => setMeta({ ...meta, vehicleNo: e.target.value })}
              placeholder="Optional"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Driver Name</label>
            <input
              type="text"
              value={meta.driverName}
              onChange={(e) => setMeta({ ...meta, driverName: e.target.value })}
              placeholder="Optional"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Sales Person Name</label>
            <input
              type="text"
              value={meta.salesPersonName}
              onChange={(e) => setMeta({ ...meta, salesPersonName: e.target.value })}
              placeholder="Optional"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Route</label>
            <input
              type="text"
              value={meta.route}
              onChange={(e) => setMeta({ ...meta, route: e.target.value })}
              placeholder="Optional"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Remarks</label>
            <input
              type="text"
              value={meta.remarks}
              onChange={(e) => setMeta({ ...meta, remarks: e.target.value })}
              placeholder="Optional remarks"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Terms &amp; Conditions</label>
            <input
              type="text"
              value={meta.termsAndConditions}
              onChange={(e) => setMeta({ ...meta, termsAndConditions: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Outstanding Amount (₹)
            </label>
            <div className="mt-1 flex gap-2">
              <input
                type="number"
                step="0.01"
                value={meta.outstandingAmount}
                onChange={(e) =>
                  setMeta({ ...meta, outstandingAmount: safeNum(e.target.value, 0) })
                }
                className="w-1/2 rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
              />
              <input
                type="date"
                value={meta.outstandingAsOn}
                onChange={(e) => setMeta({ ...meta, outstandingAsOn: e.target.value })}
                className="w-1/2 rounded-md border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                title="Outstanding as on date"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Receiver (Billed to) & Consignee (Shipped to) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Receiver (Billed to)</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Party Name <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={billedTo.name}
                onChange={(e) => setBilledTo({ ...billedTo, name: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Sub-Dist Code</label>
              <input
                type="text"
                value={billedTo.subDistCode}
                onChange={(e) => setBilledTo({ ...billedTo, subDistCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Address</label>
            <textarea
              rows={3}
              value={billedTo.address}
              onChange={(e) => setBilledTo({ ...billedTo, address: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={billedTo.phone}
                onChange={(e) => setBilledTo({ ...billedTo, phone: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">PAN No.</label>
              <input
                type="text"
                value={billedTo.pan}
                onChange={(e) => setBilledTo({ ...billedTo, pan: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700">GSTIN</label>
              <input
                type="text"
                value={billedTo.gstin}
                onChange={(e) => setBilledTo({ ...billedTo, gstin: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">State</label>
              <input
                type="text"
                value={billedTo.state}
                onChange={(e) => setBilledTo({ ...billedTo, state: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">State Code</label>
              <input
                type="text"
                value={billedTo.stateCode}
                onChange={(e) => setBilledTo({ ...billedTo, stateCode: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Consignee (Shipped to)</h2>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={sameAsBilledTo}
                onChange={(e) => {
                  setSameAsBilledTo(e.target.checked);
                  if (e.target.checked) setShippedTo({ ...billedTo });
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Same as Billed to
            </label>
          </div>

          {sameAsBilledTo ? (
            <div className="rounded-md bg-slate-50 px-4 py-6 text-xs text-slate-600 leading-relaxed">
              <p className="font-semibold text-slate-900">{billedTo.name || '—'}</p>
              <p className="mt-1 whitespace-pre-line">{billedTo.address || '—'}</p>
              <p className="mt-2 font-mono text-[11px] text-slate-500">
                Phone: {billedTo.phone || '—'} · PAN: {billedTo.pan || '—'} · GSTIN:{' '}
                {billedTo.gstin || '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                State: {billedTo.state || '—'} ({billedTo.stateCode || '—'})
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Party Name</label>
                  <input
                    type="text"
                    value={shippedTo.name}
                    onChange={(e) => setShippedTo({ ...shippedTo, name: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Sub-Dist Code</label>
                  <input
                    type="text"
                    value={shippedTo.subDistCode}
                    onChange={(e) => setShippedTo({ ...shippedTo, subDistCode: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Address</label>
                <textarea
                  rows={3}
                  value={shippedTo.address}
                  onChange={(e) => setShippedTo({ ...shippedTo, address: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={shippedTo.phone}
                    onChange={(e) => setShippedTo({ ...shippedTo, phone: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">PAN No.</label>
                  <input
                    type="text"
                    value={shippedTo.pan}
                    onChange={(e) => setShippedTo({ ...shippedTo, pan: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-700">GSTIN</label>
                  <input
                    type="text"
                    value={shippedTo.gstin}
                    onChange={(e) => setShippedTo({ ...shippedTo, gstin: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">State</label>
                  <input
                    type="text"
                    value={shippedTo.state}
                    onChange={(e) => setShippedTo({ ...shippedTo, state: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">State Code</label>
                  <input
                    type="text"
                    value={shippedTo.stateCode}
                    onChange={(e) => setShippedTo({ ...shippedTo, stateCode: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Line-Item Builder */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Line Items ({items.length})
            </h2>
            <p className="text-xs text-slate-500">
              Live stock preview updates automatically as you change quantities
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={sortByCategoryOnSave}
                onChange={(e) => setSortByCategoryOnSave(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              Group by Category
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600"
              />
              Allow Negative Stock Override
            </label>
          </div>
        </div>

        {/* Add Product Picker Bar */}
        <div className="relative border-b border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={productPickerQuery}
                onFocus={() => setProductPickerOpen(true)}
                onChange={(e) => {
                  setProductPickerQuery(e.target.value);
                  setProductPickerOpen(true);
                }}
                placeholder="Search & pick product from stock by SKU, name, or category..."
                className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-8 text-xs focus:border-blue-600 focus:outline-none"
              />
              {productPickerQuery && (
                <button
                  type="button"
                  onClick={() => setProductPickerQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setProductPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {productPickerOpen ? 'Hide Catalog' : 'Browse Stock Catalog'}
            </button>
          </div>

          {productPickerOpen && (
            <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
              {filteredCatalog.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  No matching stock products found. Add products in the Stock section first.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredCatalog.map((prod) => {
                    const avail = getAvailableForProduct(prod.id);
                    const alreadyInBill = draftQtyByProduct.get(prod.id) ?? 0;
                    const after = round2(avail - alreadyInBill);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handleAddProductLine(prod)}
                        className="flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left hover:bg-blue-50/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-900">
                            {prod.description}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            <span className="font-mono">{prod.skuCode}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{prod.category}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Rate ₹{formatINR(prod.defaultRate)}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatNumber(prod.ltrPerUom, 2)} Ltr/{prod.uom}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              after <= 0 ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            Avail: {formatQty(avail)} {prod.uom}
                          </div>
                          {alreadyInBill > 0 && (
                            <div className="text-[10px] text-blue-700 tabular-nums">
                              In bill: {formatQty(alreadyInBill)}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Stock Violation Alert */}
        {stockViolations.length > 0 && (
          <div
            className={`mx-4 mt-4 flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs ${
              allowNegativeStock
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {allowNegativeStock
                  ? 'Negative stock override enabled:'
                  : 'Stock limit exceeded:'}
              </p>
              <p className="mt-0.5">
                {stockViolations.length} item(s) exceed available stock (
                {stockViolations
                  .slice(0, 2)
                  .map(
                    (v) =>
                      `${v.description.split(' ')[0]}: avail ${formatQty(v.available)}, req ${formatQty(v.requested)}`
                  )
                  .join('; ')}
                {stockViolations.length > 2 ? '...' : ''}).
              </p>
            </div>
          </div>
        )}

        {/* Items Table */}
        {items.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-500">
              No items added to this invoice yet. Use the search bar above to add products from stock.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <th className="px-3 py-2.5 w-8 text-center">#</th>
                  <th className="px-3 py-2.5 min-w-[230px]">Description &amp; Stock Impact</th>
                  <th className="px-2 py-2.5 text-right w-20">MRP</th>
                  <th className="px-2 py-2.5 text-right w-24">Qty</th>
                  <th className="px-2 py-2.5 text-right w-24">Rate (₹)</th>
                  <th className="px-2 py-2.5 text-right w-20">Ltr</th>
                  <th className="px-2 py-2.5 text-right w-32">Discount</th>
                  <th className="px-2 py-2.5 text-right w-24">Taxable</th>
                  {gstMode === 'intra' ? (
                    <>
                      <th className="px-2 py-2.5 text-right w-24">CGST</th>
                      <th className="px-2 py-2.5 text-right w-24">SGST</th>
                    </>
                  ) : (
                    <th className="px-2 py-2.5 text-right w-28">IGST</th>
                  )}
                  <th className="px-3 py-2.5 text-right w-28">Amount</th>
                  <th className="px-2 py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => {
                  const avail = getAvailableForProduct(item.productId);
                  const totalReq = draftQtyByProduct.get(item.productId) ?? item.qty;
                  const after = round2(avail - totalReq);
                  const isOver = totalReq > avail;

                  return (
                    <tr
                      key={item.id}
                      className={isOver && !allowNegativeStock ? 'bg-red-50/40' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900 leading-snug">
                          {item.description}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.category} · HSN <span className="font-mono">{item.hsnCode}</span>
                        </div>
                        <div
                          className={`mt-1 font-mono text-[11px] tabular-nums ${
                            isOver
                              ? 'font-semibold text-red-700'
                              : after <= 10
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          Available: {formatQty(avail)} → After Bill: {formatQty(after)} {item.uom}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatINR(item.mrp)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.qty}
                          onChange={(e) =>
                            handleUpdateLine(item.id, { qty: Math.max(0, safeNum(e.target.value, 0)) })
                          }
                          className={`w-20 rounded border px-2 py-1 text-right font-mono text-xs tabular-nums focus:outline-none ${
                            isOver && !allowNegativeStock
                              ? 'border-red-400 bg-red-50 text-red-900 focus:border-red-600'
                              : 'border-slate-300 bg-white focus:border-blue-600'
                          }`}
                          aria-label={`Quantity for ${item.description}`}
                        />
                        <div className="mt-0.5 text-[10px] text-slate-400">{item.uom}</div>
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.rate}
                          onChange={(e) =>
                            handleUpdateLine(item.id, { rate: Math.max(0, safeNum(e.target.value, 0)) })
                          }
                          className="w-22 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                          aria-label={`Rate for ${item.description}`}
                        />
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatNumber(item.qtyInLtr, 2)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <select
                            value={item.discMode}
                            onChange={(e) =>
                              handleUpdateLine(item.id, {
                                discMode: e.target.value as 'percent' | 'amount',
                              })
                            }
                            className="rounded border border-slate-300 bg-slate-50 px-1 py-1 text-[10px] text-slate-700"
                            aria-label="Discount mode"
                          >
                            <option value="percent">%</option>
                            <option value="amount">₹</option>
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.discMode === 'percent' ? item.discPercent : item.discAmt}
                            onChange={(e) => {
                              const val = Math.max(0, safeNum(e.target.value, 0));
                              handleUpdateLine(
                                item.id,
                                item.discMode === 'percent' ? { discPercent: val } : { discAmt: val }
                              );
                            }}
                            className="w-18 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                            aria-label={`Discount for ${item.description}`}
                          />
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                          {item.discMode === 'percent'
                            ? `₹${formatINR(item.discAmt)}`
                            : `${formatNumber(item.discPercent, 1)}%`}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {formatINR(item.taxableValue)}
                      </td>
                      {gstMode === 'intra' ? (
                        <>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            <div>{formatINR(item.cgstAmt)}</div>
                            <div className="text-[10px] text-slate-400">{item.cgstRate}%</div>
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            <div>{formatINR(item.sgstAmt)}</div>
                            <div className="text-[10px] text-slate-400">{item.sgstRate}%</div>
                          </td>
                        </>
                      ) : (
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          <div>{formatINR(item.igstAmt)}</div>
                          <div className="text-[10px] text-slate-400">{item.igstRate}%</div>
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatINR(item.amount)}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(item.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                          aria-label={`Remove ${item.description}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Summary & Totals */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Invoice Value (In Words)</div>
            <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
              {amountInWords}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4">
            <div>
              <div className="text-[11px] text-slate-500">Total Qty</div>
              <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                {formatQty(totals.totalQty)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Total Volume (Ltr)</div>
              <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                {formatNumber(totals.totalLtr, 2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Total Disc Amt.</div>
              <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                ₹{formatINR(totals.totalDiscAmt)}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-slate-700">
            <span className="text-xs">Taxable Amt.</span>
            <span className="font-mono text-xs tabular-nums font-medium">
              ₹{formatINR(totals.taxableAmt)}
            </span>
          </div>
          {gstMode === 'intra' ? (
            <>
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-xs">SGST Amt.</span>
                <span className="font-mono text-xs tabular-nums">
                  ₹{formatINR(totals.sgstAmt)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-xs">CGST Amt.</span>
                <span className="font-mono text-xs tabular-nums">
                  ₹{formatINR(totals.cgstAmt)}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-slate-700">
              <span className="text-xs">IGST Amt.</span>
              <span className="font-mono text-xs tabular-nums">
                ₹{formatINR(totals.igstAmt)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 font-medium text-slate-900">
            <span className="text-xs">Total Amount</span>
            <span className="font-mono text-xs tabular-nums">
              ₹{formatINR(totals.totalAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={manualRoundOffEnabled}
                onChange={(e) => {
                  setManualRoundOffEnabled(e.target.checked);
                  if (e.target.checked) {
                    setManualRoundOffValue(String(totals.roundOff));
                  }
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              Round Off {manualRoundOffEnabled ? '(Manual)' : '(Auto)'}
            </label>
            {manualRoundOffEnabled ? (
              <input
                type="number"
                step="0.01"
                value={manualRoundOffValue}
                onChange={(e) => setManualRoundOffValue(e.target.value)}
                className="w-24 rounded border border-slate-300 px-2 py-0.5 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
              />
            ) : (
              <span className="font-mono text-xs tabular-nums">
                {totals.roundOff >= 0 ? `${formatINR(totals.roundOff)}` : formatINR(totals.roundOff)}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-slate-300 pt-3">
            <span className="text-sm font-bold text-slate-900">Net Payable Amount</span>
            <span className="font-mono text-lg font-bold tabular-nums text-blue-800">
              ₹{formatINR(totals.netPayableAmount)}
            </span>
          </div>
          <div className="pt-2 space-y-2.5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span className="font-medium leading-snug">{formError}</span>
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={autoDownloadPdf}
                onChange={(e) => setAutoDownloadPdf(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              Auto-download A4 PDF file on save
            </label>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 active:scale-[0.99]"
            >
              <Printer className="h-4 w-4" />
              {isRealEdit ? 'Update & Generate Tax Invoice PDF' : 'Save & Generate Tax Invoice'}
            </button>
          </div>
        </section>
      </div>
    </form>
  );
};

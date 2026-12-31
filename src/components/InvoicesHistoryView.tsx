import React, { useMemo, useState } from 'react';
import {
  Search,
  Printer,
  Pencil,
  RotateCcw,
  Trash2,
  Copy,
  Download,
  FilePlus2,
} from 'lucide-react';
import type { Invoice } from '../types/billing';
import { formatINR, formatInvoiceDate, formatNumber, formatQty, round2 } from '../utils/calculations';
import { exportInvoicesCSV } from '../utils/storage';
import { downloadTaxInvoicePdf } from '../utils/invoicePdf';

interface InvoicesHistoryViewProps {
  invoices: Invoice[];
  onViewInvoice: (invoice: Invoice) => void;
  onEditInvoice: (invoice: Invoice) => void;
  onDuplicateInvoice: (invoice: Invoice) => void;
  onCancelInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (invoice: Invoice) => void;
  onCreateNew: () => void;
}

export const InvoicesHistoryView: React.FC<InvoicesHistoryViewProps> = ({
  invoices,
  onViewInvoice,
  onEditInvoice,
  onDuplicateInvoice,
  onCancelInvoice,
  onDeleteInvoice,
  onCreateNew,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'cancelled'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((inv) => {
        if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
        if (fromDate && inv.meta.invoiceDate < fromDate) return false;
        if (toDate && inv.meta.invoiceDate > toDate) return false;
        if (!q) return true;
        return (
          inv.meta.invoiceNo.toLowerCase().includes(q) ||
          inv.billedTo.name.toLowerCase().includes(q) ||
          inv.billedTo.gstin.toLowerCase().includes(q) ||
          inv.billedTo.subDistCode.toLowerCase().includes(q) ||
          inv.meta.route.toLowerCase().includes(q)
        );
      });
  }, [invoices, search, statusFilter, fromDate, toDate]);

  const activeTotal = useMemo(
    () =>
      round2(
        filtered
          .filter((i) => i.status === 'active')
          .reduce((s, i) => s + i.totals.netPayableAmount, 0)
      ),
    [filtered]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Invoices History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, preview, print A4 PDFs, edit, or cancel bills with automatic stock restoration · ইনভয়েস হিস্ট্রি
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportInvoicesCSV(invoices)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            <FilePlus2 className="h-4 w-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-[260px]">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice no., buyer, GSTIN..."
                className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              {(['all', 'active', 'cancelled'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'all' ? 'All' : status === 'active' ? 'Active' : 'Cancelled'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                aria-label="Filter from date"
              />
              <span>to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                aria-label="Filter to date"
              />
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                  }}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 ml-1"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
            {filtered.length} invoice{filtered.length === 1 ? '' : 's'} · Active total:{' '}
            <span className="font-mono font-semibold text-slate-900">
              ₹{formatINR(activeTotal)}
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-500">
              {invoices.length === 0
                ? 'No invoices have been generated yet.'
                : 'No invoices match the current filters.'}
            </p>
            {invoices.length === 0 && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Create First Invoice
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-600">
                  <th className="px-4 py-2.5 whitespace-nowrap">Invoice No.</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Date</th>
                  <th className="px-3 py-2.5 min-w-[220px]">Receiver (Billed to)</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Status</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Items / Qty</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Vol (Ltr)</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Taxable</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Net Payable</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inv) => {
                  const isCancelled = inv.status === 'cancelled';
                  return (
                    <tr
                      key={inv.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        isCancelled ? 'bg-slate-50/50 text-slate-500' : ''
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(inv)}
                          className="hover:text-blue-700 hover:underline"
                        >
                          {inv.meta.invoiceNo}
                        </button>
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap text-slate-600">
                        {formatInvoiceDate(inv.meta.invoiceDate)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="max-w-[250px] truncate font-medium text-slate-900">
                          {inv.billedTo.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 font-mono">
                          {inv.billedTo.gstin || 'No GSTIN'} ·{' '}
                          {inv.gstMode === 'intra' ? 'CGST+SGST' : 'IGST'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            isCancelled ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {isCancelled ? 'Cancelled' : 'Active'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {inv.items.length} / {formatQty(inv.totals.totalQty)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {formatNumber(inv.totals.totalLtr, 2)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                        ₹{formatINR(inv.totals.taxableAmt)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-slate-900">
                        ₹{formatINR(inv.totals.netPayableAmount)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewInvoice(inv)}
                            className="rounded p-1.5 text-blue-700 hover:bg-blue-50 transition-colors"
                            title="View / Print A4 Invoice"
                            aria-label={`View and print ${inv.meta.invoiceNo}`}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadTaxInvoicePdf(inv)}
                            className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 transition-colors"
                            title="Download Tax Invoice PDF"
                            aria-label={`Download PDF for ${inv.meta.invoiceNo}`}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => onEditInvoice(inv)}
                              className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700 transition-colors"
                              title="Edit invoice"
                              aria-label={`Edit ${inv.meta.invoiceNo}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDuplicateInvoice(inv)}
                            className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            title="Duplicate as new draft"
                            aria-label={`Duplicate ${inv.meta.invoiceNo}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => onCancelInvoice(inv)}
                              className="rounded p-1.5 text-amber-700 hover:bg-amber-50 transition-colors"
                              title="Cancel & restore stock"
                              aria-label={`Cancel ${inv.meta.invoiceNo}`}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteInvoice(inv)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="Delete permanently"
                            aria-label={`Delete ${inv.meta.invoiceNo}`}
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
    </div>
  );
};

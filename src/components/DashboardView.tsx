import React, { useMemo } from 'react';
import {
  Plus,
  FilePlus2,
  DatabaseBackup,
  ArrowRight,
  Printer,
  AlertTriangle,
} from 'lucide-react';
import type { Invoice, NavSection, Product } from '../types/billing';
import { formatINR, formatInvoiceDate, formatNumber, formatQty, round2 } from '../utils/calculations';

interface DashboardViewProps {
  products: Product[];
  invoices: Invoice[];
  globalLowStockThreshold: number;
  onNavigate: (section: NavSection) => void;
  onQuickAddStock: () => void;
  onOpenBackup: () => void;
  onViewInvoice: (invoice: Invoice) => void;
  onUpdateThreshold: (value: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  products,
  invoices,
  globalLowStockThreshold,
  onNavigate,
  onQuickAddStock,
  onOpenBackup,
  onViewInvoice,
  onUpdateThreshold,
}) => {
  const stats = useMemo(() => {
    let totalStockBoxes = 0;
    let totalStockLtr = 0;
    let lowStockItems: Product[] = [];
    let outOfStockCount = 0;
    let inventoryValue = 0;

    for (const p of products) {
      totalStockBoxes += p.currentStock;
      totalStockLtr += p.currentStock * p.ltrPerUom;
      inventoryValue += p.currentStock * p.defaultRate;
      const threshold = p.lowStockThreshold ?? globalLowStockThreshold;
      if (p.currentStock <= 0) {
        outOfStockCount++;
        lowStockItems.push(p);
      } else if (p.currentStock <= threshold) {
        lowStockItems.push(p);
      }
    }

    lowStockItems = lowStockItems.sort((a, b) => a.currentStock - b.currentStock);

    const activeInvoices = invoices.filter((inv) => inv.status === 'active');
    const totalSalesValue = activeInvoices.reduce(
      (sum, inv) => sum + inv.totals.netPayableAmount,
      0
    );
    const totalBilledLtr = activeInvoices.reduce((sum, inv) => sum + inv.totals.totalLtr, 0);

    return {
      totalSkus: products.length,
      totalStockBoxes: round2(totalStockBoxes),
      totalStockLtr: round2(totalStockLtr),
      inventoryValue: round2(inventoryValue),
      lowStockItems,
      outOfStockCount,
      totalInvoices: activeInvoices.length,
      cancelledInvoices: invoices.length - activeInvoices.length,
      totalSalesValue: round2(totalSalesValue),
      totalBilledLtr: round2(totalBilledLtr),
    };
  }, [products, invoices, globalLowStockThreshold]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { category: string; boxes: number; ltr: number; skus: number }>();
    for (const p of products) {
      const existing = map.get(p.category) ?? { category: p.category, boxes: 0, ltr: 0, skus: 0 };
      existing.boxes += Math.max(0, p.currentStock);
      existing.ltr += Math.max(0, p.currentStock * p.ltrPerUom);
      existing.skus += 1;
      map.set(p.category, existing);
    }
    const list = Array.from(map.values()).sort((a, b) => b.boxes - a.boxes);
    const maxBoxes = list.reduce((m, c) => Math.max(m, c.boxes), 1);
    return { list: list.slice(0, 8), maxBoxes };
  }, [products]);

  const recentInvoices = useMemo(() => {
    return [...invoices]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);
  }, [invoices]);

  return (
    <div className="space-y-6">
      {/* Quick action toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Distribution Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live stock position, low-stock alerts, and GST invoice totals · ড্যাশবোর্ড
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onQuickAddStock}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Plus className="h-4 w-4 text-slate-600" />
            Add Stock Item
          </button>
          <button
            type="button"
            onClick={onOpenBackup}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <DatabaseBackup className="h-4 w-4 text-slate-600" />
            Export / Import Backup
          </button>
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <FilePlus2 className="h-4 w-4" />
            Create New Invoice
          </button>
        </div>
      </div>

      {/* 6 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total SKUs</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {stats.totalSkus}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {categoryBreakdown.list.length} active categories
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Stock Qty (Boxes)</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {formatQty(stats.totalStockBoxes)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Est. value ₹{formatINR(stats.inventoryValue)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Stock Volume (Ltr)</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {formatNumber(stats.totalStockLtr, 2)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatNumber(stats.totalBilledLtr, 2)} Ltr billed to date
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Low Stock Alerts</span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <span>Threshold ≤</span>
              <input
                type="number"
                min={0}
                max={9999}
                value={globalLowStockThreshold}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  onUpdateThreshold(val);
                }}
                className="w-14 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-[11px] tabular-nums text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
                aria-label="Low stock alert threshold"
              />
            </label>
          </div>
          <div
            className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
              stats.lowStockItems.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {stats.lowStockItems.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {stats.outOfStockCount > 0
              ? `${stats.outOfStockCount} out of stock · restock needed`
              : stats.lowStockItems.length > 0
                ? 'Items at or below reorder threshold'
                : 'All items comfortably stocked'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Invoices Generated</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {stats.totalInvoices}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {stats.cancelledInvoices > 0
              ? `${stats.cancelledInvoices} cancelled (stock restored)`
              : 'All active tax invoices'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Sales Value</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-blue-800">
            ₹{formatINR(stats.totalSalesValue)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Net payable across active bills
          </div>
        </div>
      </div>

      {/* Two-column operational workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Low Stock Alert List */}
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white flex flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">Low Stock Watchlist</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Manage stock
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 divide-y divide-slate-100">
            {stats.lowStockItems.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                No SKUs are currently at or below the low-stock threshold.
              </div>
            ) : (
              stats.lowStockItems.slice(0, 7).map((item) => {
                const isOut = item.currentStock <= 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.description}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono">{item.skuCode}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.category}</span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isOut ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {formatQty(item.currentStock)} {item.uom}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {isOut ? 'Out of stock' : `Limit ≤ ${item.lowStockThreshold}`}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Recent Invoices */}
        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white flex flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Recent Tax Invoices</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {recentInvoices.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-slate-500">No invoices generated yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('generator')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Create First Invoice
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-5 py-2.5">Invoice No.</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Billed To</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Net Payable</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentInvoices.map((inv) => (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-medium text-slate-900">
                        {inv.meta.invoiceNo}
                        {inv.status === 'cancelled' && (
                          <span className="ml-2 text-[11px] font-sans font-medium text-red-600">
                            Cancelled
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600 tabular-nums">
                        {formatInvoiceDate(inv.meta.invoiceDate)}
                      </td>
                      <td className="max-w-[210px] truncate px-3 py-3 text-xs text-slate-800">
                        {inv.billedTo.name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {formatQty(inv.totals.totalQty)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        ₹{formatINR(inv.totals.netPayableAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(inv)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          View / Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Category Stock Distribution */}
      {categoryBreakdown.list.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Stock by Category (Top Categories)
            </h2>
            <span className="text-xs text-slate-500">
              Ordered by available boxes
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {categoryBreakdown.list.map((cat) => {
              const pct = Math.max(2, Math.round((cat.boxes / categoryBreakdown.maxBoxes) * 100));
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-800">
                      {cat.category}
                      <span className="ml-1.5 font-normal text-slate-400">
                        · {cat.skus} SKU{cat.skus === 1 ? '' : 's'}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-slate-700">
                      {formatQty(cat.boxes)} Box · {formatNumber(cat.ltr, 2)} Ltr
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-700 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

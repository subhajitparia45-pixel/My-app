import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, FilePlus2, DatabaseBackup } from 'lucide-react';
import type {
  AppSettings,
  BillingStoreState,
  Invoice,
  NavSection,
  Product,
  SellerProfile,
  StockLedgerEntry,
} from './types/billing';
import { buildEmptyState, buildSeedState } from './data/seedData';
import { loadStoreState, saveStoreState } from './utils/storage';
import { downloadTaxInvoicePdf } from './utils/invoicePdf';
import {
  formatInvoiceNumber,
  generateId,
  round2,
  todayIsoDate,
} from './utils/calculations';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { InvoiceGeneratorView } from './components/InvoiceGeneratorView';
import { InvoicesHistoryView } from './components/InvoicesHistoryView';
import { TaxInvoicePrintView } from './components/TaxInvoicePrintView';
import { BackupModal } from './components/BackupModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ToastContainer, type ToastMessage } from './components/Toast';

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  inventory: 'Stock & Inventory',
  generator: 'Bill Generator',
  history: 'Invoices History',
};

export default function App() {
  const [store, setStore] = useState<BillingStoreState>(() => loadStoreState());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [autoOpenAddProduct, setAutoOpenAddProduct] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    saveStoreState(store);
  }, [store]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    setToasts((prev) => [...prev, { id: generateId('tst'), type, text }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const lowStockCount = useMemo(() => {
    return store.products.filter((p) => {
      const limit = p.lowStockThreshold ?? store.settings.globalLowStockThreshold;
      return p.currentStock <= limit;
    }).length;
  }, [store.products, store.settings.globalLowStockThreshold]);

  // --- Inventory handlers ---
  const handleSaveProduct = useCallback(
    (payload: Omit<Product, 'id' | 'updatedAt'>, editingId?: string) => {
      const nowIso = new Date().toISOString();
      setStore((prev) => {
        if (editingId) {
          const existing = prev.products.find((p) => p.id === editingId);
          if (!existing) return prev;
          const updated: Product = { ...payload, id: editingId, updatedAt: nowIso };
          const diff = round2(updated.currentStock - existing.currentStock);
          const nextLedger = [...prev.ledger];
          if (diff !== 0) {
            nextLedger.unshift({
              id: generateId('ldg'),
              timestamp: nowIso,
              productId: updated.id,
              skuCode: updated.skuCode,
              productDescription: updated.description,
              type: 'edit_adjust',
              note: 'Product edited stock quantity',
              previousStock: existing.currentStock,
              changeQty: diff,
              remainingStock: updated.currentStock,
              uom: updated.uom,
            });
          }
          return {
            ...prev,
            products: prev.products.map((p) => (p.id === editingId ? updated : p)),
            ledger: nextLedger,
          };
        }

        const created: Product = {
          ...payload,
          id: generateId('prod'),
          updatedAt: nowIso,
        };
        const openingEntry: StockLedgerEntry = {
          id: generateId('ldg'),
          timestamp: nowIso,
          productId: created.id,
          skuCode: created.skuCode,
          productDescription: created.description,
          type: 'opening',
          note: 'New SKU added',
          previousStock: 0,
          changeQty: created.currentStock,
          remainingStock: created.currentStock,
          uom: created.uom,
        };
        return {
          ...prev,
          products: [created, ...prev.products],
          ledger: [openingEntry, ...prev.ledger],
        };
      });
      pushToast('success', editingId ? 'Product updated.' : 'New product added to stock.');
    },
    [pushToast]
  );

  const handleAdjustStock = useCallback(
    (productId: string, mode: 'stock_in' | 'set_exact', value: number, note: string) => {
      const nowIso = new Date().toISOString();
      setStore((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        if (!target) return prev;
        const previousStock = target.currentStock;
        const remainingStock =
          mode === 'stock_in' ? round2(previousStock + value) : round2(value);
        const changeQty = round2(remainingStock - previousStock);
        if (changeQty === 0) return prev;

        const entry: StockLedgerEntry = {
          id: generateId('ldg'),
          timestamp: nowIso,
          productId: target.id,
          skuCode: target.skuCode,
          productDescription: target.description,
          type: mode === 'stock_in' ? 'stock_in' : 'edit_adjust',
          note,
          previousStock,
          changeQty,
          remainingStock,
          uom: target.uom,
        };

        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productId ? { ...p, currentStock: remainingStock, updatedAt: nowIso } : p
          ),
          ledger: [entry, ...prev.ledger],
        };
      });
      pushToast('success', 'Stock quantity updated and logged in ledger.');
    },
    [pushToast]
  );

  const handleDeleteProduct = useCallback(
    (product: Product) => {
      setConfirmState({
        title: 'Delete Product',
        message: `Remove "${product.description}" (SKU ${product.skuCode}) from your inventory list? Existing invoices will retain their historical line items.`,
        confirmLabel: 'Delete Product',
        destructive: true,
        onConfirm: () => {
          setStore((prev) => ({
            ...prev,
            products: prev.products.filter((p) => p.id !== product.id),
          }));
          setConfirmState(null);
          pushToast('info', `Removed SKU ${product.skuCode}.`);
        },
      });
    },
    [pushToast]
  );

  // --- Seller & Settings ---
  const handleSaveSeller = useCallback(
    (seller: SellerProfile) => {
      setStore((prev) => ({ ...prev, seller: { ...seller } }));
      pushToast('success', 'Default seller profile saved.');
    },
    [pushToast]
  );

  const handleUpdateSettings = useCallback((settings: AppSettings) => {
    setStore((prev) => ({ ...prev, settings }));
  }, []);

  const handleUpdateThreshold = useCallback((value: number) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, globalLowStockThreshold: value },
      products: prev.products.map((p) => ({ ...p, lowStockThreshold: value })),
    }));
  }, []);

  // --- Invoice handlers (atomic stock deduction & restoration) ---
  const handleSaveInvoice = useCallback(
    (invoice: Invoice, isEdit: boolean, downloadPdf = true) => {
      const nowIso = new Date().toISOString();

      setStore((prev) => {
        const productsMap = new Map(prev.products.map((p) => [p.id, { ...p }]));
        const newLedgerEntries: StockLedgerEntry[] = [];

        if (isEdit) {
          const oldInvoice = prev.invoices.find((i) => i.id === invoice.id);
          // 1. Restore stock from old active invoice
          if (oldInvoice && oldInvoice.status === 'active') {
            for (const oldItem of oldInvoice.items) {
              const prod = productsMap.get(oldItem.productId);
              if (!prod) continue;
              const prevStock = prod.currentStock;
              const nextStock = round2(prevStock + oldItem.qty);
              prod.currentStock = nextStock;
              prod.updatedAt = nowIso;
              newLedgerEntries.push({
                id: generateId('ldg'),
                timestamp: nowIso,
                productId: prod.id,
                skuCode: prod.skuCode,
                productDescription: prod.description,
                type: 'invoice_edit_restore',
                referenceInvoiceNo: oldInvoice.meta.invoiceNo,
                note: `Restored prior qty before invoice edit`,
                previousStock: prevStock,
                changeQty: oldItem.qty,
                remainingStock: nextStock,
                uom: prod.uom,
              });
            }
          }
        }

        // 2. Deduct stock for new/updated invoice lines
        for (const item of invoice.items) {
          const prod = productsMap.get(item.productId);
          if (!prod) continue;
          const prevStock = prod.currentStock;
          const nextStock = round2(prevStock - item.qty);
          prod.currentStock = nextStock;
          prod.updatedAt = nowIso;
          newLedgerEntries.push({
            id: generateId('ldg'),
            timestamp: nowIso,
            productId: prod.id,
            skuCode: prod.skuCode,
            productDescription: prod.description,
            type: 'invoice_out',
            referenceInvoiceNo: invoice.meta.invoiceNo,
            note: `Billed to ${invoice.billedTo.name}`,
            previousStock: prevStock,
            changeQty: -item.qty,
            remainingStock: nextStock,
            uom: prod.uom,
          });
        }

        const nextInvoices = isEdit
          ? prev.invoices.map((i) => (i.id === invoice.id ? invoice : i))
          : [invoice, ...prev.invoices];

        const nextSeq = isEdit ? prev.settings.nextInvoiceSeq : prev.settings.nextInvoiceSeq + 1;

        return {
          ...prev,
          products: Array.from(productsMap.values()),
          ledger: [...newLedgerEntries.reverse(), ...prev.ledger],
          invoices: nextInvoices,
          defaultReceiver: { ...invoice.billedTo },
          settings: { ...prev.settings, nextInvoiceSeq: nextSeq },
        };
      });

      let pdfNote = '';
      if (downloadPdf) {
        try {
          const filename = downloadTaxInvoicePdf(invoice);
          pdfNote = ` Downloaded ${filename}.`;
        } catch {
          pdfNote = ' Use Download PDF in the preview to save.';
        }
      }

      setEditingInvoice(null);
      setViewingInvoice(invoice);
      setActiveSection('history');
      pushToast(
        'success',
        (isEdit
          ? `Invoice ${invoice.meta.invoiceNo} updated and stock reconciled.`
          : `Invoice ${invoice.meta.invoiceNo} saved and stock deducted.`) + pdfNote
      );
    },
    [pushToast]
  );

  const handleCancelInvoice = useCallback(
    (invoice: Invoice) => {
      if (invoice.status === 'cancelled') return;
      setConfirmState({
        title: `Cancel Invoice ${invoice.meta.invoiceNo}?`,
        message:
          'Cancelling this invoice marks it as Cancelled and restores all billed quantities back to your inventory with ledger entries.',
        confirmLabel: 'Cancel & Restore Stock',
        destructive: true,
        onConfirm: () => {
          const nowIso = new Date().toISOString();
          setStore((prev) => {
            const productsMap = new Map(prev.products.map((p) => [p.id, { ...p }]));
            const restoredEntries: StockLedgerEntry[] = [];

            for (const item of invoice.items) {
              const prod = productsMap.get(item.productId);
              if (!prod) continue;
              const prevStock = prod.currentStock;
              const nextStock = round2(prevStock + item.qty);
              prod.currentStock = nextStock;
              prod.updatedAt = nowIso;
              restoredEntries.push({
                id: generateId('ldg'),
                timestamp: nowIso,
                productId: prod.id,
                skuCode: prod.skuCode,
                productDescription: prod.description,
                type: 'invoice_cancel_restore',
                referenceInvoiceNo: invoice.meta.invoiceNo,
                note: 'Invoice cancelled — stock restored',
                previousStock: prevStock,
                changeQty: item.qty,
                remainingStock: nextStock,
                uom: prod.uom,
              });
            }

            return {
              ...prev,
              products: Array.from(productsMap.values()),
              ledger: [...restoredEntries, ...prev.ledger],
              invoices: prev.invoices.map((i) =>
                i.id === invoice.id ? { ...i, status: 'cancelled', updatedAt: nowIso } : i
              ),
            };
          });
          setConfirmState(null);
          pushToast('info', `Invoice ${invoice.meta.invoiceNo} cancelled and stock restored.`);
        },
      });
    },
    [pushToast]
  );

  const handleDeleteInvoice = useCallback(
    (invoice: Invoice) => {
      const willRestore = invoice.status === 'active';
      setConfirmState({
        title: `Delete Invoice ${invoice.meta.invoiceNo}?`,
        message: willRestore
          ? 'This will permanently delete the invoice and automatically restore its billed quantities back into Stock.'
          : 'This cancelled invoice will be permanently removed from history.',
        confirmLabel: 'Delete Permanently',
        destructive: true,
        onConfirm: () => {
          const nowIso = new Date().toISOString();
          setStore((prev) => {
            const productsMap = new Map(prev.products.map((p) => [p.id, { ...p }]));
            const restoredEntries: StockLedgerEntry[] = [];

            if (willRestore) {
              for (const item of invoice.items) {
                const prod = productsMap.get(item.productId);
                if (!prod) continue;
                const prevStock = prod.currentStock;
                const nextStock = round2(prevStock + item.qty);
                prod.currentStock = nextStock;
                prod.updatedAt = nowIso;
                restoredEntries.push({
                  id: generateId('ldg'),
                  timestamp: nowIso,
                  productId: prod.id,
                  skuCode: prod.skuCode,
                  productDescription: prod.description,
                  type: 'invoice_cancel_restore',
                  referenceInvoiceNo: invoice.meta.invoiceNo,
                  note: 'Deleted active invoice — stock restored',
                  previousStock: prevStock,
                  changeQty: item.qty,
                  remainingStock: nextStock,
                  uom: prod.uom,
                });
              }
            }

            return {
              ...prev,
              products: Array.from(productsMap.values()),
              ledger: [...restoredEntries, ...prev.ledger],
              invoices: prev.invoices.filter((i) => i.id !== invoice.id),
            };
          });
          setConfirmState(null);
          pushToast(
            'info',
            willRestore
              ? `Invoice ${invoice.meta.invoiceNo} deleted and stock restored.`
              : `Invoice ${invoice.meta.invoiceNo} deleted.`
          );
        },
      });
    },
    [pushToast]
  );

  const handleDuplicateInvoice = useCallback(
    (source: Invoice) => {
      const nextNo = formatInvoiceNumber(
        store.settings.invoicePrefix,
        store.settings.nextInvoiceSeq
      );
      const clone: Invoice = {
        ...source,
        id: generateId('inv'),
        status: 'active',
        meta: {
          ...source.meta,
          invoiceNo: nextNo,
          invoiceDate: todayIsoDate(),
        },
        items: source.items.map((item) => ({ ...item, id: generateId('li') })),
      };
      // Open clone as a NEW draft (clear editingInvoice after populating via state)
      setEditingInvoice({ ...clone, id: '' });
      setActiveSection('generator');
      pushToast('info', `Duplicated items from ${source.meta.invoiceNo} into new draft ${nextNo}.`);
    },
    [store.settings.invoicePrefix, store.settings.nextInvoiceSeq, pushToast]
  );

  const handleEditInvoice = useCallback((invoice: Invoice) => {
    setViewingInvoice(null);
    setEditingInvoice(invoice);
    setActiveSection('generator');
  }, []);

  // --- Backup / Reset handlers ---
  const handleRequestResetSample = useCallback(() => {
    setConfirmState({
      title: 'Reset to PDF Sample Stock',
      message:
        'This restores all 28 SKUs, opening stock balances, and the sample Tax Invoice (RS262700274) extracted from the attached PDF. Current local changes will be replaced.',
      confirmLabel: 'Reset to Sample Data',
      destructive: false,
      onConfirm: () => {
        setStore(buildSeedState(true));
        setEditingInvoice(null);
        setViewingInvoice(null);
        setConfirmState(null);
        pushToast('success', 'Restored PDF sample catalog and invoice RS262700274.');
      },
    });
  }, [pushToast]);

  const handleRequestClearAll = useCallback(() => {
    setConfirmState({
      title: 'Clear All & Start Fresh',
      message:
        'This removes all products, invoices, and stock ledger entries while keeping your seller profile details so you can start completely fresh. Export a JSON backup first if needed.',
      confirmLabel: 'Clear Everything',
      destructive: true,
      onConfirm: () => {
        setStore((prev) => buildEmptyState(prev.seller));
        setEditingInvoice(null);
        setViewingInvoice(null);
        setConfirmState(null);
        pushToast('info', 'All stock, invoices, and ledger records cleared.');
      },
    });
  }, [pushToast]);

  const handleImportFullBackup = useCallback(
    (nextState: BillingStoreState) => {
      setStore(nextState);
      setEditingInvoice(null);
      setViewingInvoice(null);
      pushToast(
        'success',
        `Imported ${nextState.products.length} products and ${nextState.invoices.length} invoices.`
      );
    },
    [pushToast]
  );

  const handleImportStockCSV = useCallback(
    (imported: Product[], replaceAll: boolean) => {
      const nowIso = new Date().toISOString();
      setStore((prev) => {
        const ledgerEntries: StockLedgerEntry[] = imported.map((p) => ({
          id: generateId('ldg'),
          timestamp: nowIso,
          productId: p.id,
          skuCode: p.skuCode,
          productDescription: p.description,
          type: 'opening',
          note: 'Imported via Stock CSV',
          previousStock: 0,
          changeQty: p.currentStock,
          remainingStock: p.currentStock,
          uom: p.uom,
        }));
        return {
          ...prev,
          products: replaceAll ? imported : [...imported, ...prev.products],
          ledger: [...ledgerEntries, ...prev.ledger],
        };
      });
      pushToast('success', `Imported ${imported.length} products from CSV.`);
    },
    [pushToast]
  );

  const effectiveEditingInvoice =
    editingInvoice && editingInvoice.id ? editingInvoice : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          if (sec !== 'generator') setEditingInvoice(null);
          setActiveSection(sec);
        }}
        companyName={store.seller.companyName}
        brandTag={store.seller.brandTag}
        lowStockCount={lowStockCount}
        invoiceCount={store.invoices.filter((i) => i.status === 'active').length}
        onOpenBackup={() => setBackupOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="no-print lg:pl-64 flex flex-col min-h-screen">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden sm:inline text-slate-400 truncate">
                {store.seller.companyName}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <DatabaseBackup className="h-3.5 w-3.5" />
              Backup
            </button>
            {activeSection !== 'generator' && (
              <button
                type="button"
                onClick={() => {
                  setEditingInvoice(null);
                  setActiveSection('generator');
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                New Bill
              </button>
            )}
          </div>
        </header>

        {/* Active View */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeSection === 'dashboard' && (
            <DashboardView
              products={store.products}
              invoices={store.invoices}
              globalLowStockThreshold={store.settings.globalLowStockThreshold}
              onNavigate={(sec) => {
                if (sec === 'generator') setEditingInvoice(null);
                setActiveSection(sec);
              }}
              onQuickAddStock={() => {
                setAutoOpenAddProduct(true);
                setActiveSection('inventory');
              }}
              onOpenBackup={() => setBackupOpen(true)}
              onViewInvoice={(inv) => setViewingInvoice(inv)}
              onUpdateThreshold={handleUpdateThreshold}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryView
              products={store.products}
              ledger={store.ledger}
              globalLowStockThreshold={store.settings.globalLowStockThreshold}
              autoOpenAddModal={autoOpenAddProduct}
              onClearAutoOpen={() => setAutoOpenAddProduct(false)}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onAdjustStock={handleAdjustStock}
              onRequestResetSample={handleRequestResetSample}
              onRequestClearAll={handleRequestClearAll}
            />
          )}

          {activeSection === 'generator' && (
            <InvoiceGeneratorView
              key={editingInvoice ? editingInvoice.id || editingInvoice.meta.invoiceNo : 'new'}
              products={store.products}
              seller={store.seller}
              defaultReceiver={store.defaultReceiver}
              settings={store.settings}
              editingInvoice={editingInvoice}
              onSaveSeller={handleSaveSeller}
              onSaveInvoice={(inv, _isEdit, downloadPdf) =>
                handleSaveInvoice(inv, Boolean(effectiveEditingInvoice), downloadPdf)
              }
              onCancelEdit={() => {
                setEditingInvoice(null);
                setActiveSection('history');
              }}
            />
          )}

          {activeSection === 'history' && (
            <InvoicesHistoryView
              invoices={store.invoices}
              onViewInvoice={(inv) => setViewingInvoice(inv)}
              onEditInvoice={handleEditInvoice}
              onDuplicateInvoice={handleDuplicateInvoice}
              onCancelInvoice={handleCancelInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              onCreateNew={() => {
                setEditingInvoice(null);
                setActiveSection('generator');
              }}
            />
          )}
        </main>
      </div>

      {/* Printable A4 Invoice Preview Overlay */}
      {viewingInvoice && (
        <TaxInvoicePrintView
          invoice={viewingInvoice}
          onClose={() => setViewingInvoice(null)}
          onEdit={(inv) => handleEditInvoice(inv)}
        />
      )}

      {/* Backup & Settings Modal */}
      <BackupModal
        open={backupOpen}
        state={store}
        onClose={() => setBackupOpen(false)}
        onImportFullBackup={handleImportFullBackup}
        onImportStockCSV={handleImportStockCSV}
        onUpdateSettings={handleUpdateSettings}
        onRequestResetSample={handleRequestResetSample}
        onRequestClearAll={handleRequestClearAll}
      />

      {/* Reusable In-App Confirm Dialog */}
      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {/* Toast Feedback */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

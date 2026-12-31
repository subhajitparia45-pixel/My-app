import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  X,
  RotateCcw,
  Eraser,
  AlertCircle,
} from 'lucide-react';
import type { AppSettings, BillingStoreState, Product } from '../types/billing';
import {
  exportFullBackupJSON,
  exportInvoicesCSV,
  exportLedgerCSV,
  exportStockCSV,
  parseBackupJSON,
  parseStockCSV,
} from '../utils/storage';
import { safeNum } from '../utils/calculations';

interface BackupModalProps {
  open: boolean;
  state: BillingStoreState;
  onClose: () => void;
  onImportFullBackup: (nextState: BillingStoreState) => void;
  onImportStockCSV: (items: Product[], replaceAll: boolean) => void;
  onUpdateSettings: (settings: AppSettings) => void;
  onRequestResetSample: () => void;
  onRequestClearAll: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  open,
  state,
  onClose,
  onImportFullBackup,
  onImportStockCSV,
  onUpdateSettings,
  onRequestResetSample,
  onRequestClearAll,
}) => {
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceCsv, setReplaceCsv] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  function handleJsonFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJSON(String(reader.result ?? ''));
        onImportFullBackup(parsed);
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseStockCSV(String(reader.result ?? ''));
        onImportStockCSV(parsed, replaceCsv);
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to parse CSV stock file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Backup, Export &amp; Settings</h2>
            <p className="text-xs text-slate-500">
              All data is stored in your browser. Export JSON backups regularly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close backup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Full JSON Backup */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900">
              Full Workspace Backup (JSON)
            </h3>
            <p className="text-xs text-slate-500">
              Includes {state.products.length} products, {state.invoices.length} invoices,{' '}
              {state.ledger.length} ledger records, seller profile, and settings.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportFullBackupJSON(state)}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </button>
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON Backup
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleJsonFile}
                className="hidden"
              />
            </div>
          </div>

          {/* CSV Export / Import */}
          <div className="border-t border-slate-200 pt-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900">CSV Spreadsheets</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportStockCSV(state.products)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Stock CSV
              </button>
              <button
                type="button"
                onClick={() => exportLedgerCSV(state.ledger)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Ledger CSV
              </button>
              <button
                type="button"
                onClick={() => exportInvoicesCSV(state.invoices)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Invoices CSV
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 p-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={replaceCsv}
                  onChange={(e) => setReplaceCsv(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
                Replace existing stock list on CSV import
              </label>
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Stock CSV
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Defaults & Invoice Numbering */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">Invoice &amp; Alert Defaults</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  value={state.settings.invoicePrefix}
                  onChange={(e) =>
                    onUpdateSettings({ ...state.settings, invoicePrefix: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Next Invoice Seq #
                </label>
                <input
                  type="number"
                  min={1}
                  value={state.settings.nextInvoiceSeq}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...state.settings,
                      nextInvoiceSeq: Math.max(1, Math.floor(safeNum(e.target.value, 1))),
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Low Stock Threshold
                </label>
                <input
                  type="number"
                  min={0}
                  value={state.settings.globalLowStockThreshold}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...state.settings,
                      globalLowStockThreshold: Math.max(0, safeNum(e.target.value, 10)),
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Data Reset Controls */}
          <div className="border-t border-slate-200 pt-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900">Data Reset</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestResetSample();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to PDF Sample Stock
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestClearAll();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear All &amp; Start Fresh
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

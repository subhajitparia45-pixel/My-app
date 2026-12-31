import React from 'react';
import {
  LayoutDashboard,
  Package,
  FilePlus2,
  ReceiptText,
  DatabaseBackup,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/billing';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  companyName: string;
  brandTag: string;
  lowStockCount: number;
  invoiceCount: number;
  onOpenBackup: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  subLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', subLabel: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { id: 'inventory', label: 'Stock & Inventory', subLabel: 'স্টক সেকশন', icon: Package },
  { id: 'generator', label: 'Bill Generator', subLabel: 'বিল জেনারেট', icon: FilePlus2 },
  { id: 'history', label: 'Invoices History', subLabel: 'ইনভয়েস হিস্ট্রি', icon: ReceiptText },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  companyName,
  brandTag,
  lowStockCount,
  invoiceCount,
  onOpenBackup,
  mobileOpen,
  onCloseMobile,
}) => {
  const content = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold tracking-tight text-white">
            {brandTag ? `${brandTag} Ledger` : 'Wholesale Ledger'}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {companyName || 'Distributor Billing'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium leading-tight">{item.label}</div>
                  <div
                    className={`truncate text-[11px] leading-tight mt-0.5 ${
                      active ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {item.subLabel}
                  </div>
                </div>
              </div>
              {item.id === 'inventory' && lowStockCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-blue-100' : 'text-amber-400'
                  }`}
                  title={`${lowStockCount} low stock items`}
                >
                  {lowStockCount}
                </span>
              )}
              {item.id === 'history' && invoiceCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  {invoiceCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom utilities */}
      <div className="border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={() => {
            onOpenBackup();
            onCloseMobile();
          }}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <DatabaseBackup className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="truncate">Backup &amp; Settings</span>
        </button>
        <p className="mt-2 px-3 text-[11px] leading-snug text-slate-500">
          Saved locally in browser · JSON / CSV export ready
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        {content}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[80vw] flex-col shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};

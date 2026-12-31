import React from 'react';
import { Printer, X, Pencil, Download } from 'lucide-react';
import type { Invoice, InvoiceLineItem } from '../types/billing';
import { formatINR, formatInvoiceDate, formatNumber, formatQty } from '../utils/calculations';
import { downloadTaxInvoicePdf } from '../utils/invoicePdf';

interface TaxInvoicePrintViewProps {
  invoice: Invoice;
  onClose: () => void;
  onEdit?: (invoice: Invoice) => void;
}

interface GroupedRow {
  type: 'category' | 'item';
  category?: string;
  item?: InvoiceLineItem;
  srNo?: number;
}

function buildGroupedRows(items: InvoiceLineItem[]): GroupedRow[] {
  const rows: GroupedRow[] = [];
  let lastCategory = '';
  items.forEach((item, index) => {
    const cat = item.category?.trim();
    if (cat && cat !== lastCategory) {
      rows.push({ type: 'category', category: cat });
      lastCategory = cat;
    }
    rows.push({ type: 'item', item, srNo: index + 1 });
  });
  return rows;
}

export const TaxInvoicePrintView: React.FC<TaxInvoicePrintViewProps> = ({
  invoice,
  onClose,
  onEdit,
}) => {
  const rows = buildGroupedRows(invoice.items);
  const { seller, meta, billedTo, shippedTo, totals, gstMode } = invoice;

  function handlePrint() {
    window.print();
  }

  function handleDownloadPdf() {
    downloadTaxInvoicePdf(invoice);
  }

  return (
    <div className="print-only-container fixed inset-0 z-50 overflow-y-auto bg-slate-800/75 p-0 sm:p-6">
      {/* Screen-only toolbar */}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-900 px-4 py-3 text-white shadow-lg">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold">{meta.invoiceNo}</span>
            <span className="text-xs text-slate-400">
              · {formatInvoiceDate(meta.invoiceDate)} · A4 Original Tax Invoice
            </span>
            {invoice.status === 'cancelled' && (
              <span className="text-xs font-semibold text-red-400">· CANCELLED</span>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            Use Print / Save as PDF in browser dialog (set margins to Minimum or Default, A4 portrait)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onEdit && invoice.status === 'active' && (
            <button
              type="button"
              onClick={() => onEdit(invoice)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Close invoice preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Exact A4 Printable Tax Invoice Sheet */}
      <article className="invoice-sheet mx-auto bg-white p-[7mm] shadow-2xl relative">
        {invoice.status === 'cancelled' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="-rotate-12 border-4 border-red-600/35 px-8 py-3 text-4xl font-black tracking-widest text-red-600/35">
              CANCELLED
            </div>
          </div>
        )}

        {/* Outer boxed frame */}
        <div className="inv-border">
          {/* Top Distributor Header */}
          <div className="grid grid-cols-12 items-start border-b border-black px-2 py-2">
            <div className="col-span-2" />
            <div className="col-span-7 text-center">
              <h1 className="text-[16px] font-bold tracking-tight text-black leading-tight">
                {seller.companyName}
              </h1>
              <p className="mt-0.5 text-[9.5px] leading-snug text-black">
                {seller.addressLine1}
              </p>
              <p className="text-[9.5px] leading-snug text-black">
                {seller.addressLine2}
                {seller.phone ? ` Phone : ${seller.phone}` : ''}
                {seller.email ? `/ Email: ${seller.email}` : ''}
              </p>
            </div>
            <div className="col-span-3 flex flex-col items-end justify-between text-right">
              {seller.brandTag && (
                <div className="invoice-brand-mark select-none text-[32px] pr-1">
                  {seller.brandTag}
                </div>
              )}
              <div className="mt-2 text-[11px] font-medium text-black">
                Original Tax Invoice
              </div>
            </div>
          </div>

          {/* GSTIN / PAN / Vehicle Metadata Row */}
          <div className="grid grid-cols-12 border-b border-black text-[9.5px] leading-[1.45]">
            <div className="col-span-5 border-r border-black px-2 py-1">
              <div className="grid grid-cols-12">
                <span className="col-span-6">GSTIN.</span>
                <span className="col-span-6 tabular-nums">: {seller.gstin}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-6">Tax is Payable on Reverse Charge</span>
                <span className="col-span-6">: {meta.reverseCharge}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-6">Invoice No.</span>
                <span className="col-span-6 font-medium tabular-nums">: {meta.invoiceNo}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-6">Invoice Date</span>
                <span className="col-span-6 tabular-nums">
                  : {formatInvoiceDate(meta.invoiceDate)}
                </span>
              </div>
            </div>

            <div className="col-span-4 border-r border-black px-2 py-1 flex flex-col justify-between">
              <div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4">PAN No.</span>
                  <span className="col-span-8 tabular-nums">: {seller.pan}</span>
                </div>
                <div className="grid grid-cols-12">
                  <span className="col-span-4">Remarks</span>
                  <span className="col-span-8">{meta.remarks ? `: ${meta.remarks}` : ''}</span>
                </div>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-4">Delivery Date</span>
                <span className="col-span-8 tabular-nums">
                  {meta.deliveryDate ? `: ${formatInvoiceDate(meta.deliveryDate)}` : ''}
                </span>
              </div>
            </div>

            <div className="col-span-3 px-2 py-1">
              <div className="grid grid-cols-12">
                <span className="col-span-6">Vehicle No.</span>
                <span className="col-span-6">: {meta.vehicleNo}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-6">Driver Name</span>
                <span className="col-span-6">: {meta.driverName}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-6">Sales Person Name</span>
                <span className="col-span-6">: {meta.salesPersonName}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-6">Route</span>
                <span className="col-span-6">: {meta.route}</span>
              </div>
            </div>
          </div>

          {/* Receiver (Billed to) & Consignee (Shipped to) */}
          <div className="grid grid-cols-12 text-[9.5px] leading-[1.35]">
            <div className="col-span-6 border-r border-black px-2 py-1.5">
              <div>Receiver (Billed to)</div>
              <div className="font-bold text-[10px] mt-0.5">{billedTo.name}</div>
              <div className="whitespace-pre-line mt-0.5">{billedTo.address}</div>
              <div className="mt-0.5 tabular-nums">Phone No.: {billedTo.phone}</div>
              <div className="tabular-nums">PAN No.: {billedTo.pan}</div>
              <div className="grid grid-cols-12">
                <span className="col-span-5">State</span>
                <span className="col-span-7">: {billedTo.state}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-5">State Code</span>
                <span className="col-span-7">: {billedTo.stateCode}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-5">GSTIN.</span>
                <span className="col-span-7 tabular-nums">: {billedTo.gstin}</span>
              </div>
            </div>

            <div className="col-span-6 px-2 py-1.5">
              <div>Consignee (Shipped to)</div>
              <div className="font-bold text-[10px] mt-0.5">{shippedTo.name}</div>
              <div className="whitespace-pre-line mt-0.5">{shippedTo.address}</div>
              <div className="mt-0.5 tabular-nums">Phone No.: {shippedTo.phone}</div>
              <div className="tabular-nums">PAN No.: {shippedTo.pan}</div>
              <div className="grid grid-cols-12">
                <span className="col-span-5">State</span>
                <span className="col-span-7">: {shippedTo.state}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-5">State Code</span>
                <span className="col-span-7">: {shippedTo.stateCode}</span>
              </div>
              <div className="grid grid-cols-12">
                <span className="col-span-5">GSTIN.</span>
                <span className="col-span-7 tabular-nums">: {shippedTo.gstin}</span>
              </div>
            </div>
          </div>

          {/* Main Line-Items Table */}
          <table className="inv-table text-[8.8px] leading-[1.28] tabular-nums">
            <thead>
              <tr>
                <th rowSpan={2} className="w-[24px] text-center align-top">
                  Sr.
                  <br />
                  No.
                </th>
                <th rowSpan={2} className="text-center align-top">
                  Description of Goods
                </th>
                <th rowSpan={2} className="w-[50px] text-center align-top">
                  HSN
                  <br />
                  CODE
                </th>
                <th rowSpan={2} className="w-[40px] text-center align-top">
                  MRP
                </th>
                <th rowSpan={2} className="w-[28px] text-center align-top">
                  Qty
                </th>
                <th rowSpan={2} className="w-[40px] text-center align-top">
                  Rate
                </th>
                <th rowSpan={2} className="w-[28px] text-center align-top">
                  UOM
                </th>
                <th rowSpan={2} className="w-[34px] text-center align-top">
                  Qty
                  <br />
                  in Ltr
                </th>
                <th rowSpan={2} className="w-[42px] text-center align-top">
                  Disc
                  <br />
                  Amt.
                </th>
                <th rowSpan={2} className="w-[48px] text-center align-top">
                  Taxable
                  <br />
                  Value
                </th>
                <th colSpan={2} className="text-center">
                  CGST/IGST
                </th>
                <th colSpan={2} className="text-center">
                  SGST/ IGST
                </th>
                <th rowSpan={2} className="w-[54px] text-center align-top">
                  Amount
                </th>
              </tr>
              <tr>
                <th className="w-[23px] text-center">%</th>
                <th className="w-[40px] text-center">Amount</th>
                <th className="w-[23px] text-center">%</th>
                <th className="w-[40px] text-center">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                if (row.type === 'category') {
                  return (
                    <tr key={`cat_${idx}_${row.category}`}>
                      <td />
                      <td className="font-bold pt-1.5 pb-0.5 text-[8.8px]">
                        {row.category}
                      </td>
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                      <td />
                    </tr>
                  );
                }

                const item = row.item!;
                const showCgst = gstMode === 'intra';
                return (
                  <tr key={item.id}>
                    <td className="text-center">{row.srNo}</td>
                    <td className="pr-1">{item.description}</td>
                    <td className="text-center">{item.hsnCode}</td>
                    <td className="text-right">{formatINR(item.mrp)}</td>
                    <td className="text-center">{formatQty(item.qty)}</td>
                    <td className="text-right">{formatINR(item.rate)}</td>
                    <td className="text-center">{item.uom}</td>
                    <td className="text-right">{formatNumber(item.qtyInLtr, 2)}</td>
                    <td className="text-right">{formatINR(item.discAmt)}</td>
                    <td className="text-right">{formatINR(item.taxableValue)}</td>
                    <td className="text-center">
                      {showCgst ? item.cgstRate : item.igstRate}
                    </td>
                    <td className="text-right">
                      {showCgst ? formatINR(item.cgstAmt) : formatINR(item.igstAmt)}
                    </td>
                    <td className="text-center">{showCgst ? item.sgstRate : ''}</td>
                    <td className="text-right">
                      {showCgst ? formatINR(item.sgstAmt) : ''}
                    </td>
                    <td className="text-right">{formatINR(item.amount)}</td>
                  </tr>
                );
              })}

              {/* Table Subtotal Row */}
              <tr className="border-t border-b border-black font-bold">
                <td />
                <td />
                <td />
                <td />
                <td className="text-center py-1">{formatQty(totals.totalQty)}</td>
                <td />
                <td />
                <td className="text-right py-1">{formatNumber(totals.totalLtr, 2)}</td>
                <td className="text-right py-1">{formatINR(totals.totalDiscAmt)}</td>
                <td className="text-right py-1">{formatINR(totals.taxableAmt)}</td>
                <td />
                <td className="text-right py-1">
                  {gstMode === 'intra'
                    ? formatINR(totals.cgstAmt)
                    : formatINR(totals.igstAmt)}
                </td>
                <td />
                <td className="text-right py-1">
                  {gstMode === 'intra' ? formatINR(totals.sgstAmt) : ''}
                </td>
                <td className="text-right py-1">{formatINR(totals.totalAmount)}</td>
              </tr>
            </tbody>
          </table>

          {/* Bottom Summary, Words, Signatures Block */}
          <div className="inv-avoid-break grid grid-cols-12 text-[9px] leading-[1.35]">
            {/* Left column */}
            <div className="col-span-5 border-r border-black px-2 py-1.5 flex flex-col justify-between">
              <div>
                <div>Invoice Value (In words):</div>
                <div className="font-bold uppercase text-[8.8px] leading-snug mt-0.5">
                  {invoice.amountInWords}
                </div>
                <div className="mt-2">Stock Received by :</div>
                <div className="text-[7.5px] font-semibold mt-0.5">
                  Certified that the particular given above are true and correct
                </div>
                <div className="mt-1.5 font-bold text-[9px]">Terms &amp; Condition of Sale :</div>
                <div className="text-[9px]">{meta.termsAndConditions}</div>
                <div className="mt-1 text-[7.8px] leading-tight">
                  {seller.warrantyNote}
                  {seller.fssaiLicNo ? ` ${seller.fssaiLicNo}` : ''}
                </div>
              </div>
              <div className="mt-2 font-bold text-[8.8px] tabular-nums">
                Outstanding Amount : {formatINR(meta.outstandingAmount)}
                {meta.outstandingAsOn
                  ? `  as on ${formatInvoiceDate(meta.outstandingAsOn)}`
                  : ''}
              </div>
            </div>

            {/* Center Authorised Signatory */}
            <div className="col-span-3 border-r border-black px-2 py-1.5 flex flex-col justify-between">
              <div className="mt-5 font-semibold text-[9px]">
                For, {seller.companyName}
              </div>
              <div className="pt-8 text-[9px]">Authorised Signatory</div>
            </div>

            {/* Right Totals Summary */}
            <div className="col-span-4 px-2 py-1.5 flex flex-col justify-between tabular-nums">
              <div>
                <div className="flex justify-between font-bold">
                  <span>Taxable Amt:</span>
                  <span>{formatINR(totals.taxableAmt)}</span>
                </div>
                <div className="mt-1 text-center font-bold text-[8.8px]">
                  Summary of Taxes
                </div>
                <div className="mt-1.5 space-y-0.5 text-[8.8px]">
                  {gstMode === 'intra' ? (
                    <>
                      <div className="flex justify-between">
                        <span>SGST Amt :</span>
                        <span>{formatINR(totals.sgstAmt)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>CGST Amt :</span>
                        <span>{formatINR(totals.cgstAmt)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between">
                      <span>IGST Amt :</span>
                      <span>{formatINR(totals.igstAmt)}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-3 space-y-0.5 text-[9.2px] font-bold">
                <div className="flex justify-between">
                  <span>Total Amount :</span>
                  <span>{formatINR(totals.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Round Off :</span>
                  <span>{formatINR(totals.roundOff)}</span>
                </div>
                <div className="flex justify-between pt-0.5">
                  <span>Net Payable Amount :</span>
                  <span>{formatINR(totals.netPayableAmount)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Jurisdiction Bar */}
          <div className="border-t border-black px-2 py-0.5 text-[7.8px] font-bold uppercase tracking-wide">
            SUBJECT TO {seller.jurisdiction || 'MIDNAPORE'} JURISDICTION ONLY
          </div>
        </div>

        {/* Bottom outside footnote */}
        <div className="mt-1 flex items-start justify-between text-[8.2px] text-black">
          <div className="font-semibold">{seller.footerContactNote}</div>
          <div className="text-[7.5px] font-semibold">{meta.eAndOE || 'E & O E.'}</div>
          <div className="tabular-nums">
            Printing Date &amp; Time :{invoice.printedAt}
          </div>
        </div>
      </article>
    </div>
  );
};

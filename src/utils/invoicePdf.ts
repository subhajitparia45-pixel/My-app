import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Invoice, InvoiceLineItem } from '../types/billing';
import { formatINR, formatInvoiceDate, formatNumber, formatQty } from './calculations';

interface AutoTableDoc extends jsPDF {
  lastAutoTable?: { finalY: number };
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Invoice';
}

function drawBrandMark(doc: jsPDF, text: string, rightX: number, y: number, fontSize = 19) {
  if (!text) return;
  doc.saveGraphicsState();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(255, 255, 255);
  doc.setDrawColor(30, 42, 120);
  doc.setLineWidth(0.55);
  doc.text(text, rightX, y, {
    align: 'right',
    renderingMode: 'fillThenStroke',
  });
  doc.restoreGraphicsState();
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(17, 17, 17);
  doc.setLineWidth(0.2);
}

function drawPage1Header(doc: jsPDF, invoice: Invoice): number {
  const { seller, meta, billedTo, shippedTo } = invoice;
  const left = 7;
  const width = 196;
  const right = left + width;

  doc.setDrawColor(17, 17, 17);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.25);

  // --- Top Distributor Header Box ---
  const topY = 7;
  const headerH = 19;
  doc.rect(left, topY, width, headerH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(seller.companyName || 'DISTRIBUTOR', left + width * 0.48, topY + 6.2, {
    align: 'center',
    maxWidth: 118,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  const addr1 = doc.splitTextToSize(seller.addressLine1 || '', 118);
  doc.text(addr1, left + width * 0.48, topY + 10.2, { align: 'center' });

  const contactParts = [
    seller.addressLine2,
    seller.phone ? `Phone : ${seller.phone}` : '',
    seller.email ? `Email: ${seller.email}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const contactLines = doc.splitTextToSize(contactParts, 118);
  doc.text(contactLines, left + width * 0.48, topY + 13.4, { align: 'center' });

  // Brand mark + Original Tax Invoice
  drawBrandMark(doc, seller.brandTag || '', right - 2.5, topY + 9.2, 18.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text('Original Tax Invoice', right - 2.5, topY + 16.4, { align: 'right' });

  // --- Metadata 3-column Band ---
  const metaY = topY + headerH;
  const metaH = 16.5;
  const col1X = left;
  const col2X = left + 79;
  const col3X = left + 141;

  doc.rect(left, metaY, width, metaH);
  doc.line(col2X, metaY, col2X, metaY + metaH);
  doc.line(col3X, metaY, col3X, metaY + metaH);

  doc.setFontSize(6.7);
  doc.setFont('helvetica', 'normal');

  // Col 1
  const c1LabelX = col1X + 2;
  const c1ValX = col1X + 39;
  doc.text('GSTIN.', c1LabelX, metaY + 4);
  doc.text(`: ${seller.gstin || ''}`, c1ValX, metaY + 4);
  doc.text('Tax is Payable on Reverse Charge', c1LabelX, metaY + 7.6);
  doc.text(`: ${meta.reverseCharge}`, c1ValX, metaY + 7.6);
  doc.text('Invoice No.', c1LabelX, metaY + 11.2);
  doc.setFont('helvetica', 'bold');
  doc.text(`: ${meta.invoiceNo}`, c1ValX, metaY + 11.2);
  doc.setFont('helvetica', 'normal');
  doc.text('Invoice Date', c1LabelX, metaY + 14.8);
  doc.text(`: ${formatInvoiceDate(meta.invoiceDate)}`, c1ValX, metaY + 14.8);

  // Col 2
  const c2LabelX = col2X + 2;
  const c2ValX = col2X + 20;
  doc.text('PAN No.', c2LabelX, metaY + 4);
  doc.text(`: ${seller.pan || ''}`, c2ValX, metaY + 4);
  doc.text('Remarks', c2LabelX, metaY + 7.6);
  doc.text(meta.remarks ? `: ${meta.remarks}` : '', c2ValX, metaY + 7.6, { maxWidth: 40 });
  doc.text('Delivery Date', c2LabelX, metaY + 14.8);
  doc.text(
    meta.deliveryDate ? `: ${formatInvoiceDate(meta.deliveryDate)}` : '',
    c2ValX,
    metaY + 14.8
  );

  // Col 3
  const c3LabelX = col3X + 2;
  const c3ValX = col3X + 25;
  doc.text('Vehicle No.', c3LabelX, metaY + 4);
  doc.text(`: ${meta.vehicleNo || ''}`, c3ValX, metaY + 4);
  doc.text('Driver Name', c3LabelX, metaY + 7.6);
  doc.text(`: ${meta.driverName || ''}`, c3ValX, metaY + 7.6);
  doc.text('Sales Person Name', c3LabelX, metaY + 11.2);
  doc.text(`: ${meta.salesPersonName || ''}`, c3ValX, metaY + 11.2);
  doc.text('Route', c3LabelX, metaY + 14.8);
  doc.text(`: ${meta.route || ''}`, c3ValX, metaY + 14.8);

  // --- Receiver (Billed to) & Consignee (Shipped to) ---
  const partyY = metaY + metaH;
  const halfW = width / 2;
  const partyInnerW = halfW - 5;

  const billedAddrLines = doc.splitTextToSize(billedTo.address || '', partyInnerW);
  const shippedAddrLines = doc.splitTextToSize(shippedTo.address || '', partyInnerW);
  const maxAddrLines = Math.max(billedAddrLines.length, shippedAddrLines.length, 3);
  const partyH = 26 + maxAddrLines * 2.9;

  doc.rect(left, partyY, width, partyH);
  doc.line(left + halfW, partyY, left + halfW, partyY + partyH);

  const renderParty = (
    x: number,
    heading: string,
    party: typeof billedTo,
    addrLines: string[]
  ) => {
    let py = partyY + 3.6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.text(heading, x, py);

    py += 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.text(party.name || '', x, py, { maxWidth: partyInnerW });

    py += 3.3;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.text(addrLines, x, py);
    py += addrLines.length * 2.9 + 0.5;

    doc.text(`Phone No.: ${party.phone || ''}`, x, py);
    py += 3;
    doc.text(`PAN No.: ${party.pan || ''}`, x, py);
    py += 3;

    const lblW = 28;
    doc.text('State', x, py);
    doc.text(`: ${party.state || ''}`, x + lblW, py);
    py += 3;
    doc.text('State Code', x, py);
    doc.text(`: ${party.stateCode || ''}`, x + lblW, py);
    py += 3;
    doc.text('GSTIN.', x, py);
    doc.text(`: ${party.gstin || ''}`, x + lblW, py);
  };

  renderParty(left + 2, 'Receiver (Billed to)', billedTo, billedAddrLines);
  renderParty(left + halfW + 2, 'Consignee (Shipped to)', shippedTo, shippedAddrLines);

  return partyY + partyH;
}

function drawContinuationHeader(doc: jsPDF, invoice: Invoice): number {
  const { seller, meta, billedTo } = invoice;
  const left = 7;
  const width = 196;
  const right = left + width;
  const topY = 7;
  const h = 16.5;

  doc.setDrawColor(17, 17, 17);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.25);
  doc.rect(left, topY, width, h);

  doc.setFontSize(6.6);
  doc.setFont('helvetica', 'normal');
  doc.text('Invoice No.', left + 2, topY + 4);
  doc.setFont('helvetica', 'bold');
  doc.text(`: ${meta.invoiceNo}`, left + 31, topY + 4);

  doc.setFont('helvetica', 'normal');
  doc.text('Invoice Date', left + 2, topY + 7.5);
  doc.text(`: ${formatInvoiceDate(meta.invoiceDate)}`, left + 31, topY + 7.5);

  doc.text('Receiver (Billed to)', left + 2, topY + 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(billedTo.name || '', left + 2, topY + 14.5, { maxWidth: 118 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(seller.companyName || '', left + width * 0.52, topY + 4.5, {
    align: 'center',
    maxWidth: 72,
  });

  drawBrandMark(doc, seller.brandTag || '', right - 2.5, topY + 9.2, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text('Original Tax Invoice', right - 2.5, topY + 14.8, { align: 'right' });

  return topY + h;
}

function drawPageFooter(
  doc: jsPDF,
  invoice: Invoice,
  pageNumber: number,
  totalPages: number
) {
  const { seller, meta } = invoice;
  const left = 7;
  const right = 203;
  const y = 290;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(0, 0, 0);
  doc.text(seller.footerContactNote || '', left, y, { maxWidth: 90 });

  doc.setFontSize(6);
  doc.text(meta.eAndOE || 'E & O E.', 105, y, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.text(`Printing Date & Time :${invoice.printedAt}`, 168, y, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text(`Page ${pageNumber} of ${totalPages}`, right, y, { align: 'right' });
}

function drawCancelledWatermark(doc: jsPDF) {
  doc.saveGraphicsState();
  doc.setTextColor(220, 38, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(48);
  doc.text('CANCELLED', 105, 160, { align: 'center', angle: 32 });
  doc.restoreGraphicsState();
  doc.setTextColor(0, 0, 0);
}

function buildTableBody(items: InvoiceLineItem[], isIntra: boolean): Array<Array<string | number>> {
  const body: Array<Array<string | number>> = [];
  let lastCategory = '';

  items.forEach((item, index) => {
    const cat = item.category?.trim();
    if (cat && cat !== lastCategory) {
      body.push([
        '',
        `__CAT__${cat}`,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ]);
      lastCategory = cat;
    }

    body.push([
      String(index + 1),
      item.description,
      item.hsnCode,
      formatINR(item.mrp),
      formatQty(item.qty),
      formatINR(item.rate),
      item.uom,
      formatNumber(item.qtyInLtr, 2),
      formatINR(item.discAmt),
      formatINR(item.taxableValue),
      isIntra ? String(item.cgstRate) : String(item.igstRate),
      isIntra ? formatINR(item.cgstAmt) : formatINR(item.igstAmt),
      isIntra ? String(item.sgstRate) : '',
      isIntra ? formatINR(item.sgstAmt) : '',
      formatINR(item.amount),
    ]);
  });

  return body;
}

export function buildTaxInvoicePdfDoc(invoice: Invoice): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  }) as AutoTableDoc;

  const isIntra = invoice.gstMode === 'intra';
  const { seller, meta, totals } = invoice;

  const firstPageTableStartY = drawPage1Header(doc, invoice);
  const bodyRows = buildTableBody(invoice.items, isIntra);

  // Add Totals row at bottom of table
  bodyRows.push([
    '',
    '__TOTAL__',
    '',
    '',
    formatQty(totals.totalQty),
    '',
    '',
    formatNumber(totals.totalLtr, 2),
    formatINR(totals.totalDiscAmt),
    formatINR(totals.taxableAmt),
    '',
    isIntra ? formatINR(totals.cgstAmt) : formatINR(totals.igstAmt),
    '',
    isIntra ? formatINR(totals.sgstAmt) : '',
    formatINR(totals.totalAmount),
  ]);

  autoTable(doc, {
    startY: firstPageTableStartY,
    margin: { top: 23.5, left: 7, right: 7, bottom: 13 },
    theme: 'plain',
    head: [
      [
        { content: 'Sr.\nNo.', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        {
          content: 'Description of Goods',
          rowSpan: 2,
          styles: { halign: 'center', valign: 'top' },
        },
        { content: 'HSN\nCODE', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'MRP', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'Qty', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'Rate', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'UOM', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'Qty\nin Ltr', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'Disc\nAmt.', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'Taxable\nValue', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
        { content: 'CGST/IGST', colSpan: 2, styles: { halign: 'center' } },
        { content: 'SGST/ IGST', colSpan: 2, styles: { halign: 'center' } },
        { content: 'Amount', rowSpan: 2, styles: { halign: 'center', valign: 'top' } },
      ],
      [
        { content: '%', styles: { halign: 'center' } },
        { content: 'Amount', styles: { halign: 'center' } },
        { content: '%', styles: { halign: 'center' } },
        { content: 'Amount', styles: { halign: 'center' } },
      ],
    ],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: 6.1,
      cellPadding: { top: 1.0, right: 0.9, bottom: 1.0, left: 0.9 },
      textColor: [0, 0, 0],
      lineColor: [17, 17, 17],
      lineWidth: 0,
      overflow: 'linebreak',
      valign: 'top',
    },
    headStyles: {
      fontSize: 6.2,
      fontStyle: 'bold',
      fillColor: [248, 249, 250],
      textColor: [0, 0, 0],
      lineWidth: 0.22,
      lineColor: [17, 17, 17],
      cellPadding: { top: 1.1, right: 0.6, bottom: 1.1, left: 0.6 },
    },
    columnStyles: {
      0: { cellWidth: 6, halign: 'center' },
      1: { cellWidth: 53, halign: 'left' },
      2: { cellWidth: 13, halign: 'center' },
      3: { cellWidth: 11.5, halign: 'right' },
      4: { cellWidth: 7.5, halign: 'center' },
      5: { cellWidth: 11.5, halign: 'right' },
      6: { cellWidth: 7.5, halign: 'center' },
      7: { cellWidth: 9.5, halign: 'right' },
      8: { cellWidth: 12, halign: 'right' },
      9: { cellWidth: 13.5, halign: 'right' },
      10: { cellWidth: 6.5, halign: 'center' },
      11: { cellWidth: 11.5, halign: 'right' },
      12: { cellWidth: 6.5, halign: 'center' },
      13: { cellWidth: 11.5, halign: 'right' },
      14: { cellWidth: 15, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const descCell = String(data.row.raw && Array.isArray(data.row.raw) ? data.row.raw[1] : '');
      if (descCell.startsWith('__CAT__')) {
        if (data.column.index === 1) {
          data.cell.text = [descCell.replace('__CAT__', '')];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.cellPadding = { top: 1.6, right: 0.9, bottom: 0.7, left: 0.9 };
        }
      } else if (descCell === '__TOTAL__') {
        if (data.column.index === 1) {
          data.cell.text = [''];
        }
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 6.3;
        data.cell.styles.cellPadding = { top: 1.5, right: 0.9, bottom: 1.5, left: 0.9 };
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      const { doc: d, cell, row } = data;
      d.setDrawColor(17, 17, 17);
      d.setLineWidth(0.2);
      // Crisp vertical grid borders matching original PDF
      d.line(cell.x, cell.y, cell.x, cell.y + cell.height);
      if (data.column.index === 14) {
        d.line(cell.x + cell.width, cell.y, cell.x + cell.width, cell.y + cell.height);
      }
      const descCell = String(row.raw && Array.isArray(row.raw) ? row.raw[1] : '');
      if (descCell === '__TOTAL__') {
        d.line(cell.x, cell.y, cell.x + cell.width, cell.y);
        d.line(cell.x, cell.y + cell.height, cell.x + cell.width, cell.y + cell.height);
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader(doc, invoice);
      }
    },
  });

  // Draw Summary Footer Box right below table
  let summaryY = doc.lastAutoTable ? doc.lastAutoTable.finalY : firstPageTableStartY + 10;
  const summaryH = 42;
  const jurisdictionH = 4.6;
  if (summaryY + summaryH + jurisdictionH > 285) {
    doc.addPage();
    summaryY = drawContinuationHeader(doc, invoice) + 2;
  }

  const left = 7;
  const width = 196;
  const c2X = left + 82;
  const c3X = left + 132;
  const right = left + width;

  doc.setDrawColor(17, 17, 17);
  doc.setLineWidth(0.25);
  doc.rect(left, summaryY, width, summaryH);
  doc.line(c2X, summaryY, c2X, summaryY + summaryH);
  doc.line(c3X, summaryY, c3X, summaryY + summaryH);

  // Left summary column: Amount in words, received by, terms, warranty, outstanding
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Invoice Value (In words):', left + 2, summaryY + 3.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  const wordsLines = doc.splitTextToSize(invoice.amountInWords.toUpperCase(), 78);
  doc.text(wordsLines, left + 2, summaryY + 7.2);

  let ly = summaryY + 7.2 + wordsLines.length * 2.7 + 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.text('Stock Received by :', left + 2, ly);
  ly += 2.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text('Certified that the particular given above are true and correct', left + 2, ly);
  ly += 3.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('Terms & Condition of Sale :', left + 2, ly);
  ly += 2.9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(meta.termsAndConditions || 'Cash Only', left + 2, ly);
  ly += 3.1;

  doc.setFontSize(5.5);
  const warrantyText = `${seller.warrantyNote || ''}${seller.fssaiLicNo ? ` ${seller.fssaiLicNo}` : ''}`;
  const warrantyLines = doc.splitTextToSize(warrantyText, 78);
  doc.text(warrantyLines, left + 2, ly);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  const outLabel = `Outstanding Amount : ${formatINR(meta.outstandingAmount)}${
    meta.outstandingAsOn ? `  as on ${formatInvoiceDate(meta.outstandingAsOn)}` : ''
  }`;
  doc.text(outLabel, left + 2, summaryY + summaryH - 2);

  // Center column: For, Company & Authorised Signatory
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(`For, ${seller.companyName || ''}`, c2X + 2, summaryY + 13.5, { maxWidth: 46 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.text('Authorised Signatory', c2X + 2, summaryY + summaryH - 11.5);

  // Right column: Taxable, Tax Summary, Total, Round Off, Net Payable
  const rLabelX = c3X + 2;
  const rValX = right - 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('Taxable Amt:', rLabelX, summaryY + 4.2);
  doc.text(formatINR(totals.taxableAmt), rValX, summaryY + 4.2, { align: 'right' });

  doc.setFontSize(6.5);
  doc.text('Summary of Taxes', c3X + (right - c3X) / 2, summaryY + 9, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  if (isIntra) {
    doc.text('SGST Amt :', rLabelX, summaryY + 15.2);
    doc.text(formatINR(totals.sgstAmt), rValX, summaryY + 15.2, { align: 'right' });
    doc.text('CGST Amt :', rLabelX, summaryY + 19.2);
    doc.text(formatINR(totals.cgstAmt), rValX, summaryY + 19.2, { align: 'right' });
  } else {
    doc.text('IGST Amt :', rLabelX, summaryY + 15.2);
    doc.text(formatINR(totals.igstAmt), rValX, summaryY + 15.2, { align: 'right' });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.text('Total Amount :', rLabelX, summaryY + 30.8);
  doc.text(formatINR(totals.totalAmount), rValX, summaryY + 30.8, { align: 'right' });
  doc.text('Round Off :', rLabelX, summaryY + 35);
  doc.text(formatINR(totals.roundOff), rValX, summaryY + 35, { align: 'right' });
  doc.text('Net Payable Amount :', rLabelX, summaryY + 39.5);
  doc.text(formatINR(totals.netPayableAmount), rValX, summaryY + 39.5, { align: 'right' });

  // Jurisdiction bar
  const jurY = summaryY + summaryH;
  doc.rect(left, jurY, width, jurisdictionH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.text(
    `SUBJECT TO ${(seller.jurisdiction || 'MIDNAPORE').toUpperCase()} JURISDICTION ONLY`,
    left + 2,
    jurY + 3.2
  );

  // Stamp footer & optional cancelled watermark across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (invoice.status === 'cancelled') {
      drawCancelledWatermark(doc);
    }
    drawPageFooter(doc, invoice, p, totalPages);
  }

  return doc;
}

export function downloadTaxInvoicePdf(invoice: Invoice): string {
  const doc = buildTaxInvoicePdfDoc(invoice);
  const filename = `TaxInvoice_${safeFilePart(invoice.meta.invoiceNo)}.pdf`;
  doc.save(filename);
  return filename;
}

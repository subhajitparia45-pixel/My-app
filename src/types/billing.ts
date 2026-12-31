export type NavSection = 'dashboard' | 'inventory' | 'generator' | 'history';

export type GstMode = 'intra' | 'inter';

export type TaxType = 'GST' | 'IGST';

export type UomOption = 'Box' | 'Pcs' | 'Case' | 'Crate' | 'Tub' | 'Pack';

export interface Product {
  id: string;
  skuCode: string;
  category: string;
  description: string;
  hsnCode: string;
  mrp: number;
  openingStock: number;
  currentStock: number;
  uom: string;
  ltrPerUom: number;
  defaultRate: number;
  defaultDiscPercent: number;
  defaultDiscAmt: number;
  taxType: TaxType;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  lowStockThreshold: number;
  updatedAt: string;
}

export type LedgerMovementType =
  | 'opening'
  | 'stock_in'
  | 'invoice_out'
  | 'edit_adjust'
  | 'invoice_cancel_restore'
  | 'invoice_edit_restore';

export interface StockLedgerEntry {
  id: string;
  timestamp: string;
  productId: string;
  skuCode: string;
  productDescription: string;
  type: LedgerMovementType;
  referenceInvoiceNo?: string;
  note: string;
  previousStock: number;
  changeQty: number;
  remainingStock: number;
  uom: string;
}

export interface SellerProfile {
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  phone: string;
  email: string;
  brandTag: string;
  gstin: string;
  pan: string;
  fssaiLicNo: string;
  jurisdiction: string;
  footerContactNote: string;
  warrantyNote: string;
}

export interface PartyInfo {
  name: string;
  subDistCode: string;
  address: string;
  phone: string;
  pan: string;
  state: string;
  stateCode: string;
  gstin: string;
}

export interface InvoiceLineItem {
  id: string;
  productId: string;
  skuCode: string;
  category: string;
  description: string;
  hsnCode: string;
  mrp: number;
  qty: number;
  rate: number;
  uom: string;
  ltrPerUom: number;
  qtyInLtr: number;
  discMode: 'percent' | 'amount';
  discPercent: number;
  discAmt: number;
  taxableValue: number;
  cgstRate: number;
  cgstAmt: number;
  sgstRate: number;
  sgstAmt: number;
  igstRate: number;
  igstAmt: number;
  amount: number;
}

export interface InvoiceMeta {
  invoiceNo: string;
  invoiceDate: string; // YYYY-MM-DD
  reverseCharge: 'NO' | 'YES';
  vehicleNo: string;
  driverName: string;
  salesPersonName: string;
  route: string;
  remarks: string;
  deliveryDate: string; // YYYY-MM-DD or ''
  termsAndConditions: string;
  outstandingAmount: number;
  outstandingAsOn: string; // YYYY-MM-DD or ''
  eAndOE: string;
}

export interface InvoiceTotals {
  totalQty: number;
  totalLtr: number;
  totalGross: number;
  totalDiscAmt: number;
  taxableAmt: number;
  cgstAmt: number;
  sgstAmt: number;
  igstAmt: number;
  totalAmount: number;
  roundOff: number;
  netPayableAmount: number;
}

export type InvoiceStatus = 'active' | 'cancelled';

export interface Invoice {
  id: string;
  status: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
  printedAt: string;
  gstMode: GstMode;
  seller: SellerProfile;
  meta: InvoiceMeta;
  billedTo: PartyInfo;
  shippedTo: PartyInfo;
  sameAsBilledTo: boolean;
  items: InvoiceLineItem[];
  totals: InvoiceTotals;
  manualRoundOff: number | null;
  amountInWords: string;
}

export interface AppSettings {
  globalLowStockThreshold: number;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  allowNegativeStockDefault: boolean;
  defaultGstMode: GstMode;
}

export interface BillingStoreState {
  version: number;
  products: Product[];
  ledger: StockLedgerEntry[];
  invoices: Invoice[];
  seller: SellerProfile;
  defaultReceiver: PartyInfo;
  settings: AppSettings;
}

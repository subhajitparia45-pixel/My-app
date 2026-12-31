import type {
  AppSettings,
  BillingStoreState,
  Invoice,
  PartyInfo,
  Product,
  SellerProfile,
  StockLedgerEntry,
} from '../types/billing';
import {
  amountInWordsINR,
  calculateInvoiceTotals,
  createLineItemFromProduct,
  round2,
} from '../utils/calculations';

export const STORE_VERSION = 1;

export const DEFAULT_SELLER: SellerProfile = {
  companyName: 'ONKAR SALES AGENCY [DIST]',
  addressLine1: 'BARABAZAR, MIDNAPORE, WEST MIDNAPORE, WEST BENGAL-721101',
  addressLine2: 'MIDNAPORE, WEST BENGAL-721101',
  phone: '9732528012',
  email: 'prasenjitpyne65@gmail.com',
  brandTag: 'HOCCO',
  gstin: '19AJTPP6641C1ZS',
  pan: 'AJTPP6641C',
  fssaiLicNo: '',
  jurisdiction: 'MIDNAPORE',
  footerContactNote: '"ANY ISSUE RELATED TO INVOICE RATE  PLEASE CONTACT YOUR DISTRIBUTOR"',
  warrantyNote:
    'Warranty :- We here by certify that goods mentioned in this invoice is/are warranted to be of the nature and Quality which purpose to be FSSAI LIC No.',
};

export const DEFAULT_RECEIVER: PartyInfo = {
  name: 'AMBIKA ENTERPRISE [SUB DIST] [ C0082544 ]',
  subDistCode: 'C0082544',
  address:
    'KANCHICHAK,MUDIBARH KALIMATA MISTANNA BHANDAR, JAIGIRCHAK, KANCHICHAK,\nPURBA MEDINIPUR, WEST BENGAL, 721644\nKANCHICHAK - 721644\nWEST BENGAL',
  phone: '8016769017',
  pan: 'LOKPK1206B',
  state: 'WEST BENGAL',
  stateCode: 'WB',
  gstin: '19LOKPK1206B1Z4',
};

export const DEFAULT_SETTINGS: AppSettings = {
  globalLowStockThreshold: 10,
  invoicePrefix: 'RS2627',
  nextInvoiceSeq: 275,
  allowNegativeStockDefault: false,
  defaultGstMode: 'intra',
};

interface SeedRow {
  skuCode: string;
  category: string;
  description: string;
  mrp: number;
  billedQty: number;
  openingStock: number;
  rate: number;
  ltrPerUom: number;
}

// All 28 items extracted directly from AMBIKA_ENTERPRISES_INVOICE_NOVEMBER_2026_8182aa79.pdf
// HSN: 21050000 | Disc: 10% | CGST: 2.5% | SGST: 2.5% | UOM: Box
const PDF_SEED_ROWS: SeedRow[] = [
  {
    skuCode: '40000561',
    category: 'BAR_BOSSBAR',
    description: 'BOSSBAR_JAMUN [CANDIES-55ML] [12PCS] [40000561]',
    mrp: 480.0,
    billedQty: 12,
    openingStock: 48,
    rate: 374.86,
    ltrPerUom: 0.66,
  },
  {
    skuCode: '40000569',
    category: 'BAR_CANDIES',
    description: 'CHOCABOOM!_BAR [CANDIES-80ML][[8+2PCS] SCHEME [40000569]',
    mrp: 400.0,
    billedQty: 12,
    openingStock: 21, // leaves 9 (low stock alert demo)
    rate: 312.38,
    ltrPerUom: 0.8,
  },
  {
    skuCode: '40000230',
    category: 'BAR_CANDIES',
    description: 'CRUNCHY_CHOCOBAR [CANDIES-70ML][12PCS] [40000230]',
    mrp: 360.0,
    billedQty: 12,
    openingStock: 40,
    rate: 281.14,
    ltrPerUom: 0.84,
  },
  {
    skuCode: '40000279',
    category: 'BAR_CANDIES',
    description: 'JUMBO_CHOCOBAR [CANDIES-70ML][18PCS] [40000279]',
    mrp: 360.0,
    billedQty: 9,
    openingStock: 35,
    rate: 281.14,
    ltrPerUom: 1.26,
  },
  {
    skuCode: '40000096',
    category: 'BAR_CANDIES',
    description: 'MANGO_DOLLY [CANDIES-70ML][16PCS] [40000096]',
    mrp: 320.0,
    billedQty: 12,
    openingStock: 50,
    rate: 249.9,
    ltrPerUom: 1.12,
  },
  {
    skuCode: '40000103',
    category: 'BAR_CANDIES',
    description: 'MAVA_MALAII [CANDIES-35ML][20PCS] [40000103]',
    mrp: 200.0,
    billedQty: 84,
    openingStock: 160,
    rate: 156.19,
    ltrPerUom: 0.7,
  },
  {
    skuCode: '40000246',
    category: 'BAR_CANDIES',
    description: 'MINI_CHOCOBAR [CANDIES-35ML][20PCS] [40000246]',
    mrp: 200.0,
    billedQty: 48,
    openingStock: 110,
    rate: 156.19,
    ltrPerUom: 0.7,
  },
  {
    skuCode: '40000100',
    category: 'BAR_ICE CANDIES',
    description: 'ORANGE_BAR [CANDIES-50ML][20PCS] [40000100]',
    mrp: 200.0,
    billedQty: 12,
    openingStock: 42,
    rate: 156.19,
    ltrPerUom: 1.0,
  },
  {
    skuCode: '40000132',
    category: 'BAR_KULFIS',
    description: 'KESAR_TILLEWALI_KULFI [CANDIES-45ML][12PCS] [40000132]',
    mrp: 480.0,
    billedQty: 14,
    openingStock: 22, // leaves 8 (low stock alert demo)
    rate: 374.86,
    ltrPerUom: 0.54,
  },
  {
    skuCode: '40000102',
    category: 'BAR_KULFIS',
    description: 'MAVA_TILLEWALI_KULFI [CANDIES-45ML][12PCS] [40000102]',
    mrp: 360.0,
    billedQty: 28,
    openingStock: 68,
    rate: 281.14,
    ltrPerUom: 0.54,
  },
  {
    skuCode: '40000101',
    category: 'BAR_KULFIS',
    description: 'SHAHI_KULFI [CANDIES-50ML][18PCS] [40000101]',
    mrp: 360.0,
    billedQty: 36,
    openingStock: 86,
    rate: 281.14,
    ltrPerUom: 0.9,
  },
  {
    skuCode: '40000264',
    category: 'CONE_BRO CONE',
    description: 'BRO_CLASSIC_CONE_BUTTERSCOTCH [CONE-80ML] [16PCS] [40000264]',
    mrp: 320.0,
    billedQty: 32,
    openingStock: 75,
    rate: 249.9,
    ltrPerUom: 1.28,
  },
  {
    skuCode: '40000575',
    category: 'CONE_CHILLO CONE',
    description: 'CHILLO_AMERICAN_NUTS [CONE-110ML][16PCS] [40000575]',
    mrp: 640.0,
    billedQty: 12,
    openingStock: 36,
    rate: 499.81,
    ltrPerUom: 1.76,
  },
  {
    skuCode: '40000608',
    category: 'CONE_CHILLO CONE',
    description: 'CHILLO_CHOCO_VANILLA [CONE-110ML][16PCS] [40000608]',
    mrp: 400.0,
    billedQty: 24,
    openingStock: 60,
    rate: 312.38,
    ltrPerUom: 1.76,
  },
  {
    skuCode: '40000263',
    category: 'CONE_CHILLO CONE',
    description: 'CHILLO_CLASSIC_BUTTERSCOTCH [CONE-110ML] [16PCS] [40000263]',
    mrp: 560.0,
    billedQty: 12,
    openingStock: 38,
    rate: 437.33,
    ltrPerUom: 1.76,
  },
  {
    skuCode: '40000586',
    category: 'CONE_CHILLO CONE',
    description: 'CHILLO_LONAVALA CHIKKI [CONE-110ML][16PCS] [40000586]',
    mrp: 480.0,
    billedQty: 12,
    openingStock: 30,
    rate: 374.86,
    ltrPerUom: 1.76,
  },
  {
    skuCode: '40000093',
    category: 'CONE_LV CONES',
    description: 'LIL BRO_CHOCO_VANILLA [CONE-40ML][16PCS] [40000093]',
    mrp: 160.0,
    billedQty: 98,
    openingStock: 180,
    rate: 124.95,
    ltrPerUom: 0.64,
  },
  {
    skuCode: '40000491',
    category: 'CONE_OH! CONE',
    description: 'OH!CONE_HAZELNUT_MUDSLIDE [CONE-135ML] [5PCS] [40000491]',
    mrp: 500.0,
    billedQty: 21,
    openingStock: 45,
    rate: 390.48,
    ltrPerUom: 0.68,
  },
  {
    skuCode: '40000431',
    category: 'CUPS_BIG CUPS',
    description: 'CLASSIC_BUTTERSCOTCH [CUPS-80ML][8PCS] [40000431]',
    mrp: 160.0,
    billedQty: 9,
    openingStock: 39,
    rate: 124.95,
    ltrPerUom: 0.64,
  },
  {
    skuCode: '40000064',
    category: 'CUPS_JUMBO CUPS',
    description: 'AMERICAN_NUTS [CUPS-110ML][8PCS] [40000064]',
    mrp: 240.0,
    billedQty: 9,
    openingStock: 29,
    rate: 187.43,
    ltrPerUom: 0.88,
  },
  {
    skuCode: '40000548',
    category: 'CUPS_JUMBO CUPS',
    description: 'TENDER_COCONUT [CUPS-110ML][8PCS] [40000548]',
    mrp: 400.0,
    billedQty: 18,
    openingStock: 48,
    rate: 312.38,
    ltrPerUom: 0.88,
  },
  {
    skuCode: '40000079',
    category: 'CUPS_SINGLE SUNDAE CUP:',
    description: 'MANGO_SUNDAE [CUPS-75ML][12PCS] [40000079]',
    mrp: 240.0,
    billedQty: 6,
    openingStock: 16, // leaves 10 (low stock alert boundary demo)
    rate: 187.43,
    ltrPerUom: 0.9,
  },
  {
    skuCode: '40000247',
    category: 'CUPS_SMALL CUPS',
    description: 'STRAWBERRY [CUPS-50ML][16PCS] [40000247]',
    mrp: 160.0,
    billedQty: 12,
    openingStock: 44,
    rate: 124.95,
    ltrPerUom: 0.8,
  },
  {
    skuCode: '40000248',
    category: 'CUPS_SMALL CUPS',
    description: 'TUTTI_FRUTTI [CUPS-50ML][16PCS] [40000248]',
    mrp: 160.0,
    billedQty: 24,
    openingStock: 64,
    rate: 124.95,
    ltrPerUom: 0.8,
  },
  {
    skuCode: '40000249',
    category: 'CUPS_SMALL CUPS',
    description: 'VANILLA [CUPS-50ML][16PCS] [40000249]',
    mrp: 160.0,
    billedQty: 24,
    openingStock: 72,
    rate: 124.95,
    ltrPerUom: 0.8,
  },
  {
    skuCode: '40000372',
    category: 'NOVELTIES_AAMCHI',
    description: 'AAMCHI [NOVELTIES-120ML][6PCS] [40000372]',
    mrp: 1200.0,
    billedQty: 8,
    openingStock: 15, // leaves 7 (low stock alert demo)
    rate: 937.14,
    ltrPerUom: 0.72,
  },
  {
    skuCode: '40000663',
    category: 'NOVELTIES_ICECREAM',
    description: 'PAYESH_ICE_CREAM_MATKA [NOVELTIES-100ML] [6PCS] [40000663]',
    mrp: 420.0,
    billedQty: 12,
    openingStock: 34,
    rate: 328.0,
    ltrPerUom: 0.6,
  },
  {
    skuCode: '40000376',
    category: 'NOVELTIES_KULFIS',
    description: 'GT_MATKA_KULFI [NOVELTIES-100ML] [6PCS] [40000376]',
    mrp: 360.0,
    billedQty: 12,
    openingStock: 36,
    rate: 281.14,
    ltrPerUom: 0.6,
  },
];

export function buildSeedState(includeSampleInvoice = true): BillingStoreState {
  const openingIso = '2026-11-18T10:00:00.000Z';
  const invoiceIso = '2026-11-19T14:11:02.000Z';

  const products: Product[] = PDF_SEED_ROWS.map((row) => ({
    id: `prod_${row.skuCode}`,
    skuCode: row.skuCode,
    category: row.category,
    description: row.description,
    hsnCode: '21050000',
    mrp: row.mrp,
    openingStock: row.openingStock,
    currentStock: includeSampleInvoice ? row.openingStock - row.billedQty : row.openingStock,
    uom: 'Box',
    ltrPerUom: row.ltrPerUom,
    defaultRate: row.rate,
    defaultDiscPercent: 10,
    defaultDiscAmt: 0,
    taxType: 'GST',
    cgstRate: 2.5,
    sgstRate: 2.5,
    igstRate: 5,
    lowStockThreshold: DEFAULT_SETTINGS.globalLowStockThreshold,
    updatedAt: includeSampleInvoice ? invoiceIso : openingIso,
  }));

  const ledger: StockLedgerEntry[] = [];
  for (const row of PDF_SEED_ROWS) {
    ledger.push({
      id: `ldg_open_${row.skuCode}`,
      timestamp: openingIso,
      productId: `prod_${row.skuCode}`,
      skuCode: row.skuCode,
      productDescription: row.description,
      type: 'opening',
      note: 'Opening stock balance (PDF sample catalog)',
      previousStock: 0,
      changeQty: row.openingStock,
      remainingStock: row.openingStock,
      uom: 'Box',
    });
  }

  const invoices: Invoice[] = [];

  if (includeSampleInvoice) {
    const items = PDF_SEED_ROWS.map((row, index) => {
      const prod = products[index];
      return createLineItemFromProduct(prod, row.billedQty, 'intra');
    });

    const totals = calculateInvoiceTotals(items, null);
    const sampleInvoice: Invoice = {
      id: 'inv_RS262700274',
      status: 'active',
      createdAt: invoiceIso,
      updatedAt: invoiceIso,
      printedAt: '19-Nov-2026 7:41:02PM',
      gstMode: 'intra',
      seller: { ...DEFAULT_SELLER },
      meta: {
        invoiceNo: 'RS262700274',
        invoiceDate: '2026-11-19',
        reverseCharge: 'NO',
        vehicleNo: '',
        driverName: '',
        salesPersonName: '',
        route: '',
        remarks: '',
        deliveryDate: '',
        termsAndConditions: 'Cash Only',
        outstandingAmount: 0,
        outstandingAsOn: '2026-11-18',
        eAndOE: 'E & O E.',
      },
      billedTo: { ...DEFAULT_RECEIVER },
      shippedTo: { ...DEFAULT_RECEIVER },
      sameAsBilledTo: true,
      items,
      totals,
      manualRoundOff: null,
      amountInWords: amountInWordsINR(round2(totals.netPayableAmount)),
    };

    invoices.push(sampleInvoice);

    for (const row of PDF_SEED_ROWS) {
      ledger.push({
        id: `ldg_inv274_${row.skuCode}`,
        timestamp: invoiceIso,
        productId: `prod_${row.skuCode}`,
        skuCode: row.skuCode,
        productDescription: row.description,
        type: 'invoice_out',
        referenceInvoiceNo: 'RS262700274',
        note: 'Billed to AMBIKA ENTERPRISE [SUB DIST] [ C0082544 ]',
        previousStock: row.openingStock,
        changeQty: -row.billedQty,
        remainingStock: row.openingStock - row.billedQty,
        uom: 'Box',
      });
    }
  }

  // Newest ledger entries first for display
  ledger.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return {
    version: STORE_VERSION,
    products,
    ledger,
    invoices,
    seller: { ...DEFAULT_SELLER },
    defaultReceiver: { ...DEFAULT_RECEIVER },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function buildEmptyState(currentSeller?: SellerProfile): BillingStoreState {
  return {
    version: STORE_VERSION,
    products: [],
    ledger: [],
    invoices: [],
    seller: currentSeller ? { ...currentSeller } : { ...DEFAULT_SELLER },
    defaultReceiver: { ...DEFAULT_RECEIVER },
    settings: {
      ...DEFAULT_SETTINGS,
      nextInvoiceSeq: 1,
    },
  };
}

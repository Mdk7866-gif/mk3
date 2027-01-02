import PdfPrinter from 'pdfmake';
import bundledFonts from 'pdfmake/build/vfs_fonts';
import type { ContentStack, ContentTable, ContentText, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { issuerPdfDetails } from '@/lib/bill-pdf-issuers';
import type { BillKind, Issuer } from '@/lib/bill-records';
import type { BillVerificationQr } from '@/lib/bill-verification';

type SavedNumber = number | string;

interface PdfItem {
  no?: SavedNumber;
  description?: string;
  hsn?: string;
  quantity?: SavedNumber;
  rate?: SavedNumber;
  originalRate?: SavedNumber;
  discountRate?: SavedNumber;
  amount?: SavedNumber;
  taxableAmount?: SavedNumber;
  gst?: SavedNumber;
  totalAmount?: SavedNumber;
}

export interface PdfBill {
  invoiceNumber?: string;
  date?: string;
  clientName?: string;
  clientAddress?: string;
  mobile?: string;
  email?: string;
  gstin?: string;
  notes?: string;
  items?: PdfItem[];
  amountInWords?: string;
  totalAmount?: SavedNumber;
  totalAmountBeforeTax?: SavedNumber;
  cgst?: SavedNumber;
  sgst?: SavedNumber;
  igst?: SavedNumber;
  totalTaxAmount?: SavedNumber;
  totalAmountAfterTax?: SavedNumber;
}

export const pdfDocumentNames = {
  invoice: { title: 'Invoice', filename: 'invoice' },
  proformainvoice: { title: 'Proforma Invoice', filename: 'proforma-invoice' },
  gst: { title: 'Tax Invoice', filename: 'tax-invoice' },
  quotation: { title: 'Quotation', filename: 'quotation' },
  quotationdiscountrate: { title: 'Quotation', filename: 'quotation-discount' },
} satisfies Record<BillKind, { title: string; filename: string }>;

const fontAssets = bundledFonts as unknown as Record<string, string>;
const fonts = {
  Roboto: {
    normal: Buffer.from(fontAssets['Roboto-Regular.ttf'], 'base64'),
    bold: Buffer.from(fontAssets['Roboto-Medium.ttf'], 'base64'),
    italics: Buffer.from(fontAssets['Roboto-Italic.ttf'], 'base64'),
    bolditalics: Buffer.from(fontAssets['Roboto-MediumItalic.ttf'], 'base64'),
  },
};

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const numeric = (value?: SavedNumber) => {
  const number = Number.parseFloat(String(value ?? '').replaceAll(',', ''));
  return Number.isFinite(number) ? number : 0;
};
const money = (value?: SavedNumber) => currency.format(numeric(value));

function field(label: string, value: string): ContentText {
  return { text: [{ text: label + ': ', bold: true }, value], margin: [0, 0, 0, 2] };
}

function fields(values: [string, string | undefined][]): ContentText[] {
  return values.flatMap(([label, value]) => value ? [field(label, value)] : []);
}

function rate(item: PdfItem, discounted: boolean): ContentText {
  if (!discounted) return { text: money(item.rate), alignment: 'right' };

  const original = numeric(item.originalRate);
  const discountedRate = numeric(item.discountRate ?? item.rate);
  if (!original || original === discountedRate) {
    return { text: money(discountedRate), alignment: 'right' };
  }
  return {
    text: [
      { text: money(original) + '  ', decoration: 'lineThrough', color: '#64748b' },
      { text: money(discountedRate), color: '#166534', bold: true },
    ],
    alignment: 'right',
  };
}

function itemTable(items: PdfItem[], kind: BillKind): ContentTable {
  const gst = kind === 'gst';
  const discounted = kind === 'quotationdiscountrate';
  const showHsn = gst || discounted || kind === 'quotation';
  const heading = ['No.', 'Description', ...(showHsn ? ['HSN'] : []), 'Qty', 'Rate'];
  const widths: NonNullable<ContentTable['table']['widths']> = [20, '*', ...(showHsn ? [34] : []), 25, discounted ? 104 : 55];

  if (gst) {
    heading.push('Taxable value', 'GST (18%)', 'Total');
    widths.push(62, 51, 66);
  } else if (!discounted) {
    heading.push('Amount');
    widths.push(84);
  }

  const body: TableCell[][] = [
    heading.map((text, index) => ({
      text,
      bold: true,
      alignment: index === 1 ? 'left' : index < (showHsn ? 4 : 3) ? 'center' : 'right',
      fillColor: '#e9eef6',
    })),
    ...items.map((item, index) => {
      const row: TableCell[] = [
        { text: String(item.no ?? index + 1), alignment: 'center' },
        { text: item.description ?? '' },
        ...(showHsn ? [{ text: String(item.hsn || (gst ? '-' : '')), alignment: 'center' as const }] : []),
        { text: String(item.quantity ?? ''), alignment: 'center' },
        rate(item, discounted),
      ];
      if (gst) {
        row.push(
          { text: money(item.taxableAmount), alignment: 'right' },
          { text: money(item.gst), alignment: 'right' },
          { text: money(item.totalAmount), alignment: 'right', bold: true },
        );
      } else if (!discounted) {
        const amount = kind === 'quotation'
          ? item.amount ?? item.totalAmount ?? numeric(item.rate) * numeric(item.quantity)
          : item.totalAmount ?? item.amount;
        row.push({ text: money(amount), alignment: 'right' });
      }
      return row;
    }),
  ];

  return {
    margin: [0, 12, 0, 0],
    table: { widths, headerRows: 1, body },
    layout: {
      hLineWidth: () => 0.5,
      hLineColor: () => '#d9e1ed',
      vLineWidth: () => 0,
      paddingTop: () => 5,
      paddingBottom: () => 5,
      fillColor: (row) => row % 2 === 0 ? '#f8fafc' : null,
    },
  };
}

function totalTable(bill: PdfBill, items: PdfItem[], kind: BillKind): ContentTable | undefined {
  if (kind === 'quotation' || kind === 'quotationdiscountrate') return;

  const lines: [string, SavedNumber | undefined][] = kind === 'gst'
    ? [
      ['Total Amount Before Tax', bill.totalAmountBeforeTax],
      ['CGST (9%)', bill.cgst],
      ['SGST (9%)', bill.sgst],
      ['IGST (18%)', bill.igst],
      ['Total Tax Amount', bill.totalTaxAmount],
      ['Total Amount After Tax', bill.totalAmountAfterTax],
    ]
    : [['Total Amount', items.length
      ? items.reduce((sum, item) => sum + numeric(item.totalAmount ?? item.amount), 0)
      : bill.totalAmount]];
  return {
    unbreakable: true,
    layout: 'noBorders',
    table: {
      widths: ['*', 95],
      body: lines.map(([label, value], index) => {
        const bold = index === lines.length - 1;
        const fillColor = bold ? '#e9eef6' : '#f8fafc';
        return [{ text: label, bold, fillColor }, { text: money(value), alignment: 'right', bold, fillColor }];
      }),
    },
  };
}

const terms = [
  'Subject to Ahmedabad jurisdiction.',
  'Any applicable taxes will be borne by the customer.',
  'Payment by cash, crossed cheque, demand draft or net banking.',
  'Make cheque payments payable to the appropriate beneficiary as advised.',
];

export function buildBillPdf(bill: PdfBill, issuer: Issuer, kind: BillKind, qr: BillVerificationQr): TDocumentDefinitions {
  const details = issuerPdfDetails(issuer, kind);
  const { title } = pdfDocumentNames[kind];
  const items = Array.isArray(bill.items) ? bill.items.filter((item) => item && typeof item === 'object') : [];
  const numberLabel = kind === 'quotation' || kind === 'quotationdiscountrate' ? 'Quotation No.' : 'Invoice No.';
  const showTerms = kind === 'gst' || kind === 'invoice';
  const bandColor = kind === 'quotationdiscountrate' ? '#fff1e4' : '#e9eef6';
  const accent = kind === 'quotationdiscountrate' ? '#9a3412' : '#1e3a66';

  const contact = fields([['Mobile', details.mobile], ['Email', details.email], ['GSTIN', details.gstin]]);
  const bankDetails: ContentStack = {
    unbreakable: true,
    stack: details.showBankDetails ? [
      { text: 'Bank Details', style: 'label' },
      ...fields([['Bank', details.bankName], ['A/C No.', details.account], ['IFSC', details.ifsc], ['PAN', details.pan]]),
    ] : [],
  };
  const summary = totalTable(bill, items, kind);

  return {
    pageSize: 'A4',
    pageMargins: [30, 30, 30, 38],
    info: { title: [title, bill.invoiceNumber].filter(Boolean).join(' '), author: details.name },
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: '#172033', lineHeight: 1.12 },
    styles: {
      label: { bold: true, color: accent, fontSize: 10, margin: [0, 0, 0, 4] },
      sectionLabel: { bold: true, color: accent, fontSize: 10, margin: [0, 11, 0, 3] },
      note: { fontSize: 8.5, color: '#475569', margin: [0, 8, 0, 0] },
    },
    footer: (page, count) => ({
      text: 'Page ' + page + ' of ' + count,
      alignment: 'right',
      color: '#64748b',
      fontSize: 8,
      margin: [30, 10, 30, 0],
    }),
    content: [
      {
        columns: [
          {
            stack: [
              { text: details.name, bold: true, color: accent, fontSize: 19, margin: [0, 5, 0, 4] },
              { text: '(An expert in plaster of paris (POP))', italics: true, color: '#475569' },
              { text: details.address, margin: [0, 3, 0, 3] },
              ...contact,
            ],
          },
          {
            width: 94,
            alignment: 'center',
            stack: [
              { image: qr.qrDataUri, width: 88, link: qr.verificationUrl },
              { text: 'Scan or tap to verify', fontSize: 8, color: accent, link: qr.verificationUrl },
            ],
          },
        ],
        columnGap: 14,
      },
      {
        margin: [0, 10, 0, 8],
        layout: 'noBorders',
        table: {
          widths: ['*'],
          body: [[{
            text: title.toUpperCase(), bold: true, alignment: 'center', fontSize: 13, color: accent,
            fillColor: bandColor, margin: [5, 4, 5, 4],
          }]],
        },
      },
      {
        columns: [
          field(numberLabel, String(bill.invoiceNumber ?? '-')),
          { ...field('Date', bill.date || new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })), alignment: 'right' },
        ],
      },
      {
        margin: [0, 7, 0, 0],
        layout: 'noBorders',
        table: {
          widths: ['*', '*'],
          body: [[
            {
              fillColor: '#f1f5f9',
              margin: [5, 5, 5, 5],
              stack: [
                { text: 'Company Details', style: 'label' },
                field('Name', details.name),
                field('Address', details.address),
                ...contact,
              ],
            },
            {
              fillColor: '#f8fafc',
              margin: [5, 5, 5, 5],
              stack: [
                { text: 'Bill To', style: 'label' },
                field('Name', bill.clientName || '-'),
                ...fields([
                  ['Address', bill.clientAddress], ['Mobile', bill.mobile],
                  ['Email', bill.email], ['GSTIN', bill.gstin],
                ]),
              ],
            },
          ]],
        },
      },
      itemTable(items, kind),
      {
        margin: [0, 12, 0, 0],
        columnGap: 14,
        columns: summary
          ? [bankDetails, { width: 243, stack: [summary] }]
          : [bankDetails],
      },
      ...(bill.amountInWords ? [{ ...field('Amount in Words', bill.amountInWords), style: 'note' }] : []),
      ...(showTerms ? [
        { text: 'Terms & Conditions', style: 'sectionLabel' },
        { ol: terms, fontSize: 8.5, color: '#475569' },
      ] : []),
      ...(bill.notes ? [{ text: 'Notes', style: 'sectionLabel' }, { text: bill.notes }] : []),
      ...(showTerms ? [{
        text: 'Certified that the particulars above are true and correct. For ' + details.shortName + '.',
        style: 'note',
      }] : []),
      {
        unbreakable: true,
        stack: [
          {
            margin: [0, 28, 0, 0],
            columnGap: 20,
            columns: ['Customer Signature', 'Authorised Signatory'].map((text) => ({
              stack: [
                { text: '________________________', alignment: 'center', color: '#64748b' },
                { text, bold: true, alignment: 'center', margin: [0, 3, 0, 0] },
              ],
            })),
          },
          { text: 'This is a computer-generated document.', alignment: 'center', fontSize: 8, color: '#64748b', margin: [0, 12, 0, 0] },
        ],
      },
    ],
  };
}

export async function renderBillPdf(definition: TDocumentDefinitions): Promise<Uint8Array<ArrayBuffer>> {
  const document = new PdfPrinter(fonts).createPdfKitDocument(definition);
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.once('error', reject);
    document.once('end', () => resolve(Uint8Array.from(Buffer.concat(chunks))));
    document.end();
  });
}

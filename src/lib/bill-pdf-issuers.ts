import type { Issuer } from './bill-issuers';
import type { BillKind } from './bill-records';

const billPdfIssuers = {
  mustak: {
    name: 'MUSTAK ISHAMOHAMMAD KHAN',
    shortName: 'MUSTAK KHAN',
    address: 'C-1/207 Marjan Residency Nr. Alkuba Canal Road, Vatva, Ahmedabad - 382440, Gujarat',
    mobile: '9979174216',
    email: 'mustakkhan.mk550@gmail.com',
    gstin: '24BEQPK9997B1ZW',
    gstinPlaceholder: false,
    bankName: 'SBI BANK-SHAHALAM GATE',
    account: '30391756262',
    ifsc: 'SBIN0003046',
    pan: 'BEQPK9997B',
  },
  mushahid: {
    name: 'MUSHAHID KHAN',
    shortName: 'MUSHAHID KHAN',
    address: 'C-1/207 Marjan Residency Nr. Alkuba Canal Road, Vatva, Ahmedabad - 382440, Gujarat',
    mobile: '9023199465',
    email: 'mujamahe@gmail.com',
    gstin: '24BEQPK9997B1ZW',
    gstinPlaceholder: false,
    bankName: 'SBI BANK-LAMBHA',
    account: '42005260280',
    ifsc: 'SBIN0016026',
    pan: 'GDYPM4112E',
  },
  mujahid: {
    name: 'KHAN MUJAHIDRAZA MUSTAKBHAI',
    shortName: 'KHAN MUJAHIDRAZA MUSTAKBHAI',
    address: 'C-1/207 Marjan Residency, Nr. Alkuba Canal Road, Vatva, Ahmedabad - 382440, Gujarat',
    mobile: '',
    email: '',
    gstin: '24BEQPK9997B1ZW',
    gstinPlaceholder: true,
    bankName: '',
    account: process.env.MUJAHID_BANK_ACCOUNT?.trim() ?? '',
    ifsc: 'SBIN0016026',
    pan: process.env.MUJAHID_PAN?.trim() ?? '',
  },
} satisfies Record<Issuer, Record<string, string | boolean>>;

export class BillPdfConfigurationError extends Error {}

export function issuerPdfDetails(issuer: Issuer, kind: BillKind) {
  const details = billPdfIssuers[issuer];
  if (issuer === 'mujahid' && (!details.account || !details.pan)) {
    throw new BillPdfConfigurationError('Set MUJAHID_BANK_ACCOUNT and MUJAHID_PAN to generate Mujahid PDFs.');
  }

  const proforma = kind === 'proformainvoice';
  const quotation = kind === 'quotation' || kind === 'quotationdiscountrate';
  const gstin = details.gstinPlaceholder ? `${details.gstin} (placeholder)` : details.gstin;
  return {
    ...details,
    name: proforma ? details.shortName : details.name,
    gstin: issuer === 'mustak' && proforma ? '' : issuer === 'mushahid' && quotation ? '-' : gstin,
    showBankDetails: !proforma || issuer === 'mujahid',
  };
}

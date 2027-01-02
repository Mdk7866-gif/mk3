import type { MustakTemplateIssuer } from './bill-issuers';

export const billPdfIssuers = {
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
} satisfies Record<MustakTemplateIssuer, Record<string, string | boolean>>;

export function issuerPdfDetails(issuer: MustakTemplateIssuer) {
  const details = billPdfIssuers[issuer];
  if (issuer === 'mujahid' && (!details.account || !details.pan)) {
    throw new Error('Set MUJAHID_BANK_ACCOUNT and MUJAHID_PAN to generate Mujahid PDFs.');
  }
  const gstin = details.gstinPlaceholder ? `${details.gstin} (placeholder)` : details.gstin;
  return { ...details, gstin };
}

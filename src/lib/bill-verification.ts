import { randomBytes } from 'node:crypto';
import { ObjectId, type Db } from 'mongodb';
import QRCode from 'qrcode';
import { activeBill, billCollection, billFilter, type BillKind, type Issuer } from './bill-records';

export const verificationTokenPattern = /^[a-f0-9]{64}$/;

export async function createBillVerificationQr(db: Db, issuer: Issuer, kind: BillKind, id: ObjectId) {
  const collection = db.collection(billCollection(issuer, kind));
  const scope = { ...billFilter(kind), _id: id };
  const options = { projection: { verificationToken: 1 } };
  const bill = await collection.findOne(scope, options);
  if (!bill) throw new Error('Bill is no longer available.');

  let token: unknown = bill.verificationToken;
  if (typeof token !== 'string' || !verificationTokenPattern.test(token)) {
    // The filter lets two concurrent downloads reuse the same token.
    const updated = await collection.findOneAndUpdate(
      { ...scope, verificationToken: token ?? null },
      { $set: { verificationToken: randomBytes(32).toString('hex') } },
      { ...options, returnDocument: 'after' },
    );
    token = updated?.verificationToken ?? (await collection.findOne(scope, options))?.verificationToken;
  }
  if (typeof token !== 'string' || !verificationTokenPattern.test(token)) {
    throw new Error('Could not create bill verification link.');
  }

  const publicSite = process.env.WEBSITE_DEPLOYEMENT || process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL ||
    process.env.VERCEL_URL || 'http://localhost:3000';
  const base = /^https?:\/\//i.test(publicSite) ? publicSite : `https://${publicSite}`;
  const url = new URL(`/verifyqrcodefrontend${issuer}`, base);
  const type = kind === 'proformainvoice' ? 'invoice' : kind;
  url.hash = new URLSearchParams({ id: id.toHexString(), type, token }).toString();
  const verificationUrl = url.toString();
  return { verificationUrl, qrDataUri: await QRCode.toDataURL(verificationUrl) };
}

export type BillVerificationQr = Awaited<ReturnType<typeof createBillVerificationQr>>;

export function findVerifiedBill(db: Db, issuer: Issuer, kind: Exclude<BillKind, 'proformainvoice'>, id: string, token: string) {
  return db.collection(billCollection(issuer, kind)).findOne({
    ...activeBill, _id: new ObjectId(id), verificationToken: token,
  }, {
    projection: {
      _id: 0, invoiceNumber: 1, invoiceVariant: 1, date: 1, clientName: 1, clientAddress: 1,
      email: 1, mobile: 1, gstin: 1, notes: 1, items: 1, totalAmount: 1, amountInWords: 1,
      totalAmountBeforeTax: 1, cgst: 1, sgst: 1, totalTaxAmount: 1, totalAmountAfterTax: 1,
      createdAt: 1,
    },
  });
}

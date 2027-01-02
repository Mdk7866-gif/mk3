import { NextResponse, type NextRequest } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { isBillIssuer } from '@/lib/bill-issuers';
import { validBillId } from '@/lib/bill-records';
import { findVerifiedBill, verificationTokenPattern } from '@/lib/bill-verification';

const verificationTypes = ['invoice', 'gst', 'quotation', 'quotationdiscountrate'] as const;
const headers = { 'Cache-Control': 'no-store' };

export function GET() {
  return NextResponse.json({ message: 'A current bill verification link is required.' }, { status: 404, headers });
}

export async function POST(request: NextRequest) {
  const body: { issuer?: unknown; type?: unknown; id?: unknown; token?: unknown } | null =
    await request.json().catch(() => null);
  const { issuer, id, token } = body ?? {};
  const kind = verificationTypes.find((type) => type === body?.type);
  if (!isBillIssuer(issuer) || !kind || typeof id !== 'string' || !validBillId(id) ||
      typeof token !== 'string' || !verificationTokenPattern.test(token)) {
    return NextResponse.json({ message: 'A current bill verification link is required.' }, { status: 400, headers });
  }

  try {
    const client = await clientPromise;
    const bill = await findVerifiedBill(client.db('mk3'), issuer, kind, id, token);
    if (!bill) return NextResponse.json({ message: 'Bill verification link is invalid or no longer available.' }, { status: 404, headers });

    const { invoiceVariant, ...details } = bill;
    return NextResponse.json({
      ...details,
      verified: true,
      message: 'Document verified against our records.',
      issuer,
      documentType: invoiceVariant === 'proformainvoice' ? 'proformainvoice' : kind,
    }, { headers });
  } catch (error) {
    console.error('Error verifying bill:', error);
    return NextResponse.json({ message: 'Verification is temporarily unavailable.' }, { status: 500, headers });
  }
}

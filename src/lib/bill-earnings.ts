import { NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import type { MustakTemplateIssuer } from '@/lib/bill-issuers';
import { activeBill, billCollection } from '@/lib/bill-records';

type GstDoc = {
  totalAmountAfterTax: number;
};

type InvoiceDoc = {
  totalAmount: number;
};

export async function getEarnings(issuer: MustakTemplateIssuer) {
  try {
    const client = await clientPromise;
    const db = client.db('mk3');

    const gstResult = await db
      .collection<GstDoc>(billCollection(issuer, 'gst'))
      .aggregate<{ _id: null; total: number }>([
        { $match: activeBill },
        {
          $group: {
            _id: null,
            total: { $sum: '$totalAmountAfterTax' },
          },
        },
      ])
      .toArray();

    const invoiceResult = await db
      .collection<InvoiceDoc>(billCollection(issuer, 'invoice'))
      .aggregate<{ _id: null; total: number }>([
        { $match: activeBill },
        {
          $group: {
            _id: null,
            total: { $sum: '$totalAmount' },
          },
        },
      ])
      .toArray();

    return NextResponse.json({
      gstTotal: gstResult[0]?.total ?? 0,
      invoiceTotal: invoiceResult[0]?.total ?? 0,
    });
  } catch (error) {
    console.error('Error fetching issuer earnings:', issuer, error);
    return NextResponse.json(
      { error: 'Failed to fetch earnings' },
      { status: 500 }
    );
  }
}

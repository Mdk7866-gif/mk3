import { ObjectId, type Filter, type Document } from 'mongodb';
import { NextResponse, type NextRequest } from 'next/server';
import { billCollection, billFilter, billKinds, validBillId, type BillKind } from '@/lib/bill-records';
import { billSessionRequired } from '@/lib/bill-session';
import clientPromise from '@/lib/mongodb';
import { isBillIssuer } from '@/lib/bill-issuers';

type Context = { params: Promise<{ issuer: string; kind: string }> };
const noStore = { 'Cache-Control': 'no-store' };

async function documentScope(context: Context) {
  const { issuer, kind } = await context.params;
  if (!isBillIssuer(issuer) || !billKinds.includes(kind as BillKind)) return null;

  const billKind = kind as BillKind;
  const client = await clientPromise;
  return {
    collection: client.db('mk3').collection(billCollection(issuer, billKind)),
    filter: billFilter(billKind),
    isInvoice: billKind === 'invoice' || billKind === 'proformainvoice',
  };
}

export async function GET(request: NextRequest, context: Context) {
  const denied = billSessionRequired(request);
  if (denied) return denied;

  const { searchParams } = request.nextUrl;
  const id = searchParams.get('id');
  const before = searchParams.get('before');
  if ((id !== null && !validBillId(id)) || (before !== null && !validBillId(before))) {
    return NextResponse.json({ message: 'Invalid bill ID.' }, { status: 400 });
  }

  try {
    const scope = await documentScope(context);
    if (!scope) return NextResponse.json({ message: 'Unknown bill type.' }, { status: 404 });
    const { collection, filter } = scope;

    if (id !== null) {
      const bill = await collection.findOne({ ...filter, _id: new ObjectId(id) }, {
        projection: {
          invoiceNumber: 1, revision: 1, date: 1, clientName: 1, clientAddress: 1,
          email: 1, mobile: 1, gstin: 1, notes: 1, items: 1,
        },
      });
      if (!bill) return NextResponse.json({ message: 'Bill not found.' }, { status: 404 });
      const { _id, ...details } = bill;
      return NextResponse.json({ ...details, id: _id.toHexString(), revision: bill.revision ?? 0 }, { headers: noStore });
    }

    const pageFilter: Filter<Document> = { ...filter };
    if (before !== null) pageFilter._id = { $lt: new ObjectId(before) };
    const pageSize = 25;
    const bills = await collection.find(pageFilter, {
      projection: { invoiceNumber: 1, clientName: 1, date: 1, invoiceVariant: 1 },
    }).sort({ _id: -1 }).limit(pageSize + 1).toArray();
    const entries = bills.slice(0, pageSize).map(({ _id, invoiceNumber, clientName, date, invoiceVariant }) => ({
      id: _id.toHexString(), invoiceNumber, clientName, date,
      legacyInvoice: scope.isInvoice && !invoiceVariant,
    }));
    return NextResponse.json({
      entries,
      next: bills.length > pageSize ? entries[pageSize - 1].id : null,
    }, { headers: noStore });
  } catch (error) {
    console.error('Could not read bill history:', error);
    return NextResponse.json({ message: 'Could not load saved bills.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const denied = billSessionRequired(request);
  if (denied) return denied;
  const id = request.nextUrl.searchParams.get('id');
  if (!validBillId(id)) return NextResponse.json({ message: 'Invalid bill ID.' }, { status: 400 });

  try {
    const scope = await documentScope(context);
    if (!scope) return NextResponse.json({ message: 'Unknown bill type.' }, { status: 404 });
    const result = await scope.collection.updateOne(
      { ...scope.filter, _id: new ObjectId(id) },
      { $set: { deletedAt: new Date() } },
    );
    if (!result.matchedCount) return NextResponse.json({ message: 'Bill not found.' }, { status: 404 });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('Could not delete bill:', error);
    return NextResponse.json({ message: 'Could not delete the bill.' }, { status: 500 });
  }
}

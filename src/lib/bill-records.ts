import { type Collection, type Db, type Document, type Filter, MongoServerError, ObjectId } from 'mongodb';
import { NextResponse, type NextRequest } from 'next/server';
import type { Issuer } from './bill-issuers';

export const activeBill = { deletedAt: { $exists: false } };
export const billKinds = ['invoice', 'proformainvoice', 'gst', 'quotation', 'quotationdiscountrate'] as const;
export type BillKind = (typeof billKinds)[number];
export type { Issuer } from './bill-issuers';

export function billCollection(issuer: Issuer, kind: BillKind) {
  return issuer + (kind === 'proformainvoice' ? 'invoice' : kind);
}

export function billFilter(kind: BillKind) {
  if (kind === 'invoice' || kind === 'proformainvoice') {
    return { ...activeBill, invoiceVariant: { $in: [kind, null] } };
  }
  return activeBill;
}

export function validBillId(id: string | null): id is string {
  return id !== null && /^[a-f\d]{24}$/i.test(id);
}

export function findBillForPdf<T extends Document>(collection: Collection<T>, kind: BillKind, id: string | null) {
  const filter = billFilter(kind);
  if (id !== null) {
    return collection.findOne({ ...filter, _id: new ObjectId(id) } as Filter<T>);
  }
  return collection.findOne(filter as Filter<T>, { sort: { createdAt: -1, _id: -1 } });
}

export async function nextBillNumber(db: Db, collectionName: string, prefix: string, year: string) {
  const counters = db.collection<{ _id: string; sequence: number }>('billNumberCounters');
  const _id = `${collectionName}:${year}`;
  const advance = () => counters.findOneAndUpdate({ _id }, { $inc: { sequence: 1 } }, { returnDocument: 'after' });
  let counter = await advance();
  if (!counter) {
    const numberPrefix = `${prefix}-${year}-`;
    const [previous] = await db.collection(collectionName).aggregate<{ maximum: number }>([
      { $match: { invoiceNumber: { $regex: `^${numberPrefix}[0-9]+$` } } },
      {
        $group: {
          _id: null,
          maximum: { $max: { $toLong: { $arrayElemAt: [{ $split: ['$invoiceNumber', '-'] }, 2] } } },
        },
      },
    ]).toArray();
    try {
      await counters.insertOne({ _id, sequence: previous?.maximum ?? 0 });
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    }
    counter = await advance();
  }
  if (!counter) throw new Error('Could not allocate a bill number.');
  return `${prefix}-${year}-${String(counter.sequence).padStart(3, '0')}`;
}

export async function updateBill(request: NextRequest, collection: Collection, kind: BillKind, fields: Document) {
  const id = request.nextUrl.searchParams.get('id');
  const revisionParam = request.nextUrl.searchParams.get('revision');
  const revision = Number(revisionParam);
  if (!validBillId(id) || revisionParam === null || !Number.isSafeInteger(revision) || revision < 0) {
    return NextResponse.json({ message: 'Invalid bill ID or revision.' }, { status: 400 });
  }
  const scope = { ...billFilter(kind), _id: new ObjectId(id) };
  const revisionFilter = revision === 0 ? { $in: [null, 0] } : revision;
  const updated = await collection.findOneAndUpdate(
    { ...scope, revision: revisionFilter },
    { $set: { ...fields, updatedAt: new Date(), revision: revision + 1 } },
    { returnDocument: 'after', projection: { invoiceNumber: 1, revision: 1 } },
  );
  if (!updated) {
    if (await collection.findOne(scope, { projection: { _id: 1 } })) {
      return NextResponse.json({ message: 'This bill was changed elsewhere. Reopen it before editing.' }, { status: 409 });
    }
    return NextResponse.json({ message: 'Bill not found.' }, { status: 404 });
  }
  return NextResponse.json({ id, invoiceNumber: updated.invoiceNumber, revision: updated.revision });
}

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { billCollection, nextBillNumber, updateBill } from '@/lib/bill-records';
import type { MustakTemplateIssuer } from '@/lib/bill-issuers';
import { billSessionRequired } from '@/lib/bill-session';

// Define the expected shape of a single item
interface Item {
  no: number;
  description: string;
  hsn?: string; // Optional
  quantity: number;
  rate: number;
  amount: number;
}

// Define the expected shape of the invoice data
interface InvoiceData {
  date: string; // Format: DD/MM/YYYY
  clientName: string;
  clientAddress: string;
  email?: string; // Optional
  mobile?: string; // Optional
  gstin?: string; // Optional
  notes?: string; // Optional
  items: Item[];
  totalAmount: number;
  amountInWords: string;
}

// MongoDB connection URI from environment variables
const dbName = 'mk3';

export async function saveBill(req: NextRequest, issuer: MustakTemplateIssuer) {
  const denied = billSessionRequired(req);
  if (denied) return denied;
  try {
    const body: InvoiceData = await req.json().catch(() => null);

    // Validate required fields
    if (
      !body ||
      !body.date ||
      !body.clientName ||
      !body.clientAddress ||
      (!body.email && !body.mobile) || // At least one of email or mobile required
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      !body.totalAmount ||
      !body.amountInWords
    ) {
      return NextResponse.json(
        {
          message:
            'Missing required fields: date, clientName, clientAddress, at least one of email or mobile, items, totalAmount, and amountInWords are required',
        },
        { status: 400 },
      );
    }

    // Validate date format (DD/MM/YYYY)
    const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!dateRegex.test(body.date)) {
      return NextResponse.json(
        { message: 'Invalid date format. Use DD/MM/YYYY' },
        { status: 400 },
      );
    }

    // Validate items
    for (const item of body.items) {
      if (!item.no || !item.description || !item.quantity || !item.rate || !item.amount) {
        return NextResponse.json(
          {
            message:
              'Each item must have no, description, quantity, rate, and amount',
          },
          { status: 400 },
        );
      }
    }

    // Connect to MongoDB
    const client = await clientPromise;
    const db = client.db(dbName);

    const fields = {
      date: body.date,
      clientName: body.clientName,
      clientAddress: body.clientAddress,
      email: body.email || '',
      mobile: body.mobile || '',
      gstin: body.gstin || '',
      notes: body.notes || '',
      items: body.items,
      totalAmount: body.totalAmount,
      amountInWords: body.amountInWords,
    };

    const kind = req.nextUrl.searchParams.get('variant') === 'proforma' ? 'proformainvoice' : 'invoice';

    const collectionName = billCollection(issuer, 'invoice');
    const collection = db.collection(collectionName);
    if (req.method === 'PATCH') return await updateBill(req, collection, kind, fields);

    const year = body.date.split('/')[2];
    const invoiceNumber = await nextBillNumber(db, collectionName, 'INV', year);
    const result = await collection.insertOne({
      ...fields,
      invoiceNumber,
      issuer,
      documentType: 'invoice',
      invoiceVariant: kind,
      createdAt: new Date(),
    });

    return NextResponse.json(
      {
        message: 'Invoice saved successfully',
        id: result.insertedId.toString(),
        invoiceId: result.insertedId.toString(),
        revision: 0,
        invoiceNumber,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error('Error saving invoice to MongoDB:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      {
        message: `Failed to save invoice: ${errorMessage}`,
      },
      { status: 500 },
    );
  }
}

// src/app/api/mushahidsaveinvoice/route.ts

import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import clientPromise from '@/lib/mongodb';
import { nextBillNumber, updateBill } from '@/lib/bill-records';
import { billSessionRequired } from '@/lib/bill-session';

// Define the expected shape of a single item
interface Item {
  no: number;
  description: string;
  hsn?: string;
  quantity: number;
  rate: number;
  amount: number;
}

// Define the expected shape of the invoice data
interface InvoiceData {
  date: string;
  clientName: string;
  clientAddress: string;
  email?: string;
  mobile?: string;
  gstin?: string;
  notes?: string;
  items: Item[];
  totalAmount: number;
  amountInWords: string;
}

const dbName = 'mk3';
const collectionName = 'mushahidinvoice';


async function saveBill(req: NextRequest) {
  const denied = billSessionRequired(req);
  if (denied) return denied;
  try {
    const body: InvoiceData = await req.json().catch(() => null);

    // Required validation
    if (
      !body ||
      !body.date ||
      !body.clientName ||
      !body.clientAddress ||
      (!body.email && !body.mobile) ||
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      !body.totalAmount ||
      !body.amountInWords
    ) {
      return NextResponse.json(
        { message: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Date validation
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(body.date)) {
      return NextResponse.json(
        { message: 'Invalid date format. Use DD/MM/YYYY' },
        { status: 400 }
      );
    }

    // Validate items
    for (const item of body.items) {
      if (!item.no || !item.description || !item.quantity || !item.rate || !item.amount) {
        return NextResponse.json(
          { message: 'Each item must have no, description, quantity, rate, and amount' },
          { status: 400 }
        );
      }
    }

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

    const collection = db.collection(collectionName);
    if (req.method === 'PATCH') return await updateBill(req, collection, kind, fields);

    const year = body.date.split('/')[2];
    const invoiceNumber = await nextBillNumber(db, collectionName, 'INV', year);
    const baseUrl = process.env.WEBSITE_DEPLOYEMENT || 'http://localhost:3000';
    const qrCode = await QRCode.toDataURL(
      `\${baseUrl}/verifyqrcodefrontendmushahid?invoiceNumber=\${invoiceNumber}&type=invoice`,
    );
    const result = await collection.insertOne({
      ...fields,
      invoiceNumber,
      issuer: 'mushahid',
      documentType: 'invoice',
      invoiceVariant: kind,
      qrCode,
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
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error('Error saving invoice:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { message: `Failed to save invoice: ${errorMessage}` },
      { status: 500 }
    );
  }
}

export const POST = saveBill;
export const PATCH = saveBill;

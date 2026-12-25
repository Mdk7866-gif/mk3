// src/app/api/mustaksavequotation/route.ts
import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import clientPromise from '@/lib/mongodb';
import { nextBillNumber, updateBill } from '@/lib/bill-records';
import { billSessionRequired } from '@/lib/bill-session';

// Define the expected shape of a single item
interface Item {
  no: number;
  description: string;
  hsn?: string; // Optional
  quantity: number;
  rate: number;
}

// Define the expected shape of the quotation data
interface QuotationData {
  date: string; // Format: DD/MM/YYYY
  clientName: string;
  clientAddress: string;
  email?: string; // Optional
  mobile?: string; // Optional
  gstin?: string; // Optional
  notes?: string; // Optional
  items: Item[];
}

// MongoDB connection URI from environment variables
const dbName = 'mk3';
const collectionName = 'mustakquotation';

async function saveBill(req: NextRequest) {
  const denied = billSessionRequired(req);
  if (denied) return denied;
  try {
    // Parse the request body
    const body: QuotationData = await req.json().catch(() => null);

    // Validate required fields
    if (
      !body ||
      !body.date ||
      !body.clientName ||
      !body.clientAddress ||
      (!body.email && !body.mobile) || // At least one of email or mobile required
      !Array.isArray(body.items) ||
      body.items.length === 0
    ) {
      return NextResponse.json(
        {
          message:
            'Missing required fields: date, clientName, clientAddress, at least one of email or mobile, and items are required',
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
      if (!item.no || !item.description || !item.quantity || !item.rate) {
        return NextResponse.json(
          {
            message:
              'Each item must have no, description, quantity, and rate',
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
    };
    const kind = 'quotation';

    const collection = db.collection(collectionName);
    if (req.method === 'PATCH') return await updateBill(req, collection, kind, fields);

    const year = body.date.split('/')[2];
    const quotationNumber = await nextBillNumber(db, collectionName, 'QT', year);
    const baseUrl = process.env.WEBSITE_DEPLOYEMENT || 'http://localhost:3000';
    const qrCode = await QRCode.toDataURL(
      `\${baseUrl}/verifyqrcodefrontendmustak?invoiceNumber=\${quotationNumber}&type=quotation`,
    );
    const result = await collection.insertOne({
      ...fields,
      invoiceNumber: quotationNumber,
      issuer: 'mustak',
      documentType: 'quotation',
      qrCode,
      createdAt: new Date(),
    });

    return NextResponse.json(
      {
        message: 'Quotation saved successfully',
        id: result.insertedId.toString(),
        quotationId: result.insertedId.toString(),
        revision: 0,
        invoiceNumber: quotationNumber,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error('Error saving quotation to MongoDB:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      {
        message: `Failed to save quotation: ${errorMessage}`,
      },
      { status: 500 },
    );
  }
}

export const POST = saveBill;
export const PATCH = saveBill;

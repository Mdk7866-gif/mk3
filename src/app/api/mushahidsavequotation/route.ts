// src/app/api/mushahidsavequotation/route.ts
import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import clientPromise from '@/lib/mongodb';
import { nextBillNumber, updateBill } from '@/lib/bill-records';
import { billSessionRequired } from '@/lib/bill-session';

interface Item {
  no: number;
  description: string;
  hsn?: string;
  quantity: number;
  rate: number;
}

interface QuotationData {
  date: string;
  clientName: string;
  clientAddress: string;
  email?: string;
  mobile?: string;
  gstin?: string;
  notes?: string;
  items: Item[];
}

const dbName = 'mk3';
const collectionName = 'mushahidquotation';


// QT-YYYY-NNN generator
async function saveBill(req: NextRequest) {
  const denied = billSessionRequired(req);
  if (denied) return denied;
  try {
    const body: QuotationData = await req.json().catch(() => null);

    // Validation
    if (
      !body ||
      !body.date ||
      !body.clientName ||
      !body.clientAddress ||
      (!body.email && !body.mobile) ||
      !Array.isArray(body.items) ||
      body.items.length === 0
    ) {
      return NextResponse.json(
        { message: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(body.date)) {
      return NextResponse.json(
        { message: 'Invalid date format. Use DD/MM/YYYY' },
        { status: 400 }
      );
    }

    for (const item of body.items) {
      if (!item.no || !item.description || !item.quantity || !item.rate) {
        return NextResponse.json(
          { message: 'Each item must have no, description, quantity, and rate' },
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
    };
    const kind = 'quotation';

    const collection = db.collection(collectionName);
    if (req.method === 'PATCH') return await updateBill(req, collection, kind, fields);

    const year = body.date.split('/')[2];
    const quotationNumber = await nextBillNumber(db, collectionName, 'QT', year);
    const baseUrl = process.env.WEBSITE_DEPLOYEMENT || 'http://localhost:3000';
    const qrCode = await QRCode.toDataURL(
      `\${baseUrl}/verifyqrcodefrontendmushahid?invoiceNumber=\${quotationNumber}&type=quotation`,
    );
    const result = await collection.insertOne({
      ...fields,
      invoiceNumber: quotationNumber,
      issuer: 'mushahid',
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
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error('Error saving quotation:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { message: `Failed to save quotation: ${errorMessage}` },
      { status: 500 }
    );
  }
}

export const POST = saveBill;
export const PATCH = saveBill;

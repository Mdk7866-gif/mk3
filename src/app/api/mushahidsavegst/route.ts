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
  taxableAmount: number;
  gst: number; // 18%
  totalAmount: number;
}

// Define the expected shape of the GST invoice data
interface GstInvoiceData {
  date: string; // Format: DD/MM/YYYY
  clientName: string;
  clientAddress: string;
  email?: string; // Optional
  mobile?: string; // Optional
  gstin?: string; // Optional
  notes?: string; // Optional
  items: Item[];
  totalAmountBeforeTax: number;
  cgst: number; // 9%
  sgst: number; // 9%
  totalTaxAmount: number;
  totalAmountAfterTax: number;
  amountInWords: string;
}

// MongoDB connection URI from environment variables
const dbName = 'mk3';
const collectionName = 'mushahidgst';

async function saveBill(req: NextRequest) {
  const denied = billSessionRequired(req);
  if (denied) return denied;
  try {
    // Parse the request body
    const body: GstInvoiceData = await req.json().catch(() => null);

    // Validate required fields
    if (
      !body ||
      !body.date ||
      !body.clientName ||
      !body.clientAddress ||
      (!body.email && !body.mobile) || // At least one of email or mobile required
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.totalAmountBeforeTax === undefined ||
      body.cgst === undefined ||
      body.sgst === undefined ||
      body.totalTaxAmount === undefined ||
      body.totalAmountAfterTax === undefined ||
      !body.amountInWords
    ) {
      return NextResponse.json(
        {
          message:
            'Missing required fields: date, clientName, clientAddress, at least one of email or mobile, items, totalAmountBeforeTax, cgst, sgst, totalTaxAmount, totalAmountAfterTax, and amountInWords are required',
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
      if (
        !item.no ||
        !item.description ||
        !item.quantity ||
        !item.rate ||
        item.taxableAmount === undefined ||
        item.gst === undefined ||
        item.totalAmount === undefined
      ) {
        return NextResponse.json(
          {
            message:
              'Each item must have no, description, quantity, rate, taxableAmount, gst, and totalAmount',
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
      gstin: body.gstin || '', // Default to empty string if not provided
      notes: body.notes || '', // Default to empty string if not provided
      items: body.items,
      totalAmountBeforeTax: body.totalAmountBeforeTax,
      cgst: body.cgst,
      sgst: body.sgst,
      totalTaxAmount: body.totalTaxAmount,
      totalAmountAfterTax: body.totalAmountAfterTax,
      amountInWords: body.amountInWords,
    };
    const kind = 'gst';

    const collection = db.collection(collectionName);
    if (req.method === 'PATCH') return await updateBill(req, collection, kind, fields);

    const year = body.date.split('/')[2];
    const invoiceNumber = await nextBillNumber(db, collectionName, 'INV', year);
    const baseUrl = process.env.WEBSITE_DEPLOYEMENT || 'http://localhost:3000';
    const qrCode = await QRCode.toDataURL(
      `\${baseUrl}/verifyqrcodefrontendmushahid?invoiceNumber=\${invoiceNumber}&type=gst`,
    );
    const result = await collection.insertOne({
      ...fields,
      invoiceNumber,
      issuer: 'mushahid',
      documentType: 'gst',
      qrCode,
      createdAt: new Date(),
    });

    return NextResponse.json(
      {
        message: 'GST invoice saved successfully',
        id: result.insertedId.toString(),
        invoiceId: result.insertedId.toString(),
        revision: 0,
        invoiceNumber,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error('Error saving GST invoice to MongoDB:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      {
        message: `Failed to save GST invoice: ${errorMessage}`,
      },
      { status: 500 },
    );
  }
}

export const POST = saveBill;
export const PATCH = saveBill;

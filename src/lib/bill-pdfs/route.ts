import { NextResponse, type NextRequest } from 'next/server';
import { BillPdfConfigurationError } from '@/lib/bill-pdf-issuers';
import { billCollection, findBillForPdf, validBillId, type BillKind, type Issuer } from '@/lib/bill-records';
import { billSessionRequired } from '@/lib/bill-session';
import { createBillVerificationQr } from '@/lib/bill-verification';
import clientPromise from '@/lib/mongodb';
import { buildBillPdf, pdfDocumentNames, renderBillPdf, type PdfBill } from './render';

export async function generatePdf(request: NextRequest, issuer: Issuer, kind: BillKind) {
  const denied = billSessionRequired(request);
  if (denied) return denied;

  const id = request.nextUrl.searchParams.get('id');
  if (id !== null && !validBillId(id)) {
    return NextResponse.json({ message: 'Invalid bill ID.' }, { status: 400 });
  }

  try {
    const db = (await clientPromise).db('mk3');
    const bill = await findBillForPdf(db.collection<PdfBill>(billCollection(issuer, kind)), kind, id);
    if (!bill) return NextResponse.json({ message: 'Bill not found.' }, { status: 404 });

    const qr = await createBillVerificationQr(db, issuer, kind, bill._id);
    const pdf = await renderBillPdf(buildBillPdf(bill, issuer, kind, qr));
    const { filename } = pdfDocumentNames[kind];
    const invoiceNumber = String(bill.invoiceNumber ?? '').replace(/[^a-zA-Z0-9._-]/g, '-');
    const downloadName = invoiceNumber ? filename + '-' + invoiceNumber : filename;

    return new NextResponse(pdf, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="' + downloadName + '.pdf"',
      },
    });
  } catch (error) {
    if (error instanceof BillPdfConfigurationError) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    console.error('Could not generate bill PDF:', { issuer, kind, id }, error);
    return NextResponse.json({ message: 'Could not generate the PDF. Try downloading the saved bill again.' }, { status: 500 });
  }
}

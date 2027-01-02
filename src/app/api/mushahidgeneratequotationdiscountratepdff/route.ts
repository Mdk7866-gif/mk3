import type { NextRequest } from 'next/server';
import { generatePdf } from '@/lib/bill-pdfs/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: NextRequest) {
  return generatePdf(request, 'mushahid', 'quotationdiscountrate');
}

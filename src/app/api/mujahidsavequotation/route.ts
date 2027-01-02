import type { NextRequest } from 'next/server';
import { saveBill } from '@/lib/bill-saves/quotation';

export function POST(request: NextRequest) {
  return saveBill(request, 'mujahid');
}

export const PATCH = POST;

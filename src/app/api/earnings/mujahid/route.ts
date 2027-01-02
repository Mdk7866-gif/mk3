import { getEarnings } from '@/lib/bill-earnings';

export function GET() {
  return getEarnings('mujahid');
}

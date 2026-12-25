import { NextResponse, type NextRequest } from 'next/server';
import { billSessionCookie, billSessionSeconds, createBillSession, hasBillSession, passwordMatches } from '@/lib/bill-session';

export function GET(request: NextRequest) {
  return NextResponse.json({ authenticated: hasBillSession(request) }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  const password = process.env.MK3_PASSWORD;
  if (!password) {
    return NextResponse.json({ message: 'Set MK3_PASSWORD on the server to enable sign-in.' }, { status: 503 });
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ message: 'Expected a JSON request.' }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  if (!passwordMatches(body?.password, password)) {
    return NextResponse.json({ message: 'Incorrect password. Please try again.' }, { status: 401 });
  }

  const response = NextResponse.json({ authenticated: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(billSessionCookie, createBillSession(password), {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:' || process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: billSessionSeconds,
  });
  return response;
}

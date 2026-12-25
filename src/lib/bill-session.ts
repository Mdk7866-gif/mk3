import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

export const billSessionCookie = 'mk3_session';
export const billSessionSeconds = 8 * 60 * 60;

export function passwordMatches(input: unknown, password: string) {
  if (typeof input !== 'string' || input.length > 1024) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(input), digest(password));
}

function sign(expires: string, password: string) {
  return createHmac('sha256', password).update(`mk3-session:${expires}`).digest('hex');
}

export function createBillSession(password: string) {
  const expires = String(Math.floor(Date.now() / 1000) + billSessionSeconds);
  return `${expires}.${sign(expires, password)}`;
}

export function hasBillSession(request: NextRequest) {
  const password = process.env.MK3_PASSWORD;
  const session = request.cookies.get(billSessionCookie)?.value;
  if (!password || !session) return false;

  const [expires, signature, extra] = session.split('.');
  if (extra !== undefined || !/^\d+$/.test(expires) || !/^[a-f0-9]{64}$/.test(signature ?? '')) return false;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(sign(expires, password), 'hex'));
}

export function billSessionRequired(request: NextRequest) {
  if (hasBillSession(request)) return null;
  return NextResponse.json({ message: 'Sign in to manage saved bills.' }, { status: 401 });
}

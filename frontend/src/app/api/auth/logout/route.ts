import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/lib/server-auth';

export async function POST() {
  const response = NextResponse.json({ authenticated: false }, { status: 200 });
  response.cookies.set(AUTH_COOKIE_NAME, '', authCookieOptions(0));
  return response;
}

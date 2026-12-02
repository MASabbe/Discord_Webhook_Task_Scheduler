import { NextRequest, NextResponse } from 'next/server';

const AUTH_COOKIE_NAME = 'ts_api_key';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasCookie = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  if (pathname === '/login') {
    if (hasCookie) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  if (!hasCookie) {
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api/auth|api/v1|_next/static|_next/image|favicon.ico).*)'],
};

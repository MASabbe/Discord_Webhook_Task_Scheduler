import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  authCookieOptions,
  getApiKeyFromCookie,
  getBackendInternalUrl,
} from '@/lib/server-auth';

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const apiKey = await getApiKeyFromCookie();
  if (!apiKey) {
    return NextResponse.json(
      { statusCode: 401, error: 'Unauthorized', message: 'Authentication required' },
      { status: 401 },
    );
  }

  const { path } = await context.params;
  const joinedPath = path.map((segment) => encodeURIComponent(segment)).join('/');
  const queryString = request.nextUrl.search;
  const targetUrl = `${getBackendInternalUrl()}/api/v1/${joinedPath}${queryString}`;

  const headers = new Headers();
  headers.set('X-API-Key', apiKey);
  headers.set('Accept', 'application/json');

  let body: string | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const rawBody = await request.text();
    if (rawBody.length > 0) {
      headers.set('Content-Type', 'application/json');
      body = rawBody;
    }
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });

    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }

    const contentType = upstream.headers.get('content-type') ?? 'application/json';
    const responseText = await upstream.text();

    const response = new NextResponse(responseText, {
      status: upstream.status,
      headers: {
        'Content-Type': contentType,
      },
    });

    if (upstream.status === 401) {
      response.cookies.set(AUTH_COOKIE_NAME, '', authCookieOptions(0));
    }

    return response;
  } catch (error: unknown) {
    const isTimeout = error instanceof Error && error.name === 'TimeoutError';
    return NextResponse.json(
      {
        statusCode: isTimeout ? 504 : 502,
        error: isTimeout ? 'Gateway Timeout' : 'Bad Gateway',
        message: isTimeout
          ? 'Backend API request timed out'
          : 'Unable to communicate with backend API',
      },
      { status: isTimeout ? 504 : 502 },
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PATCH = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;

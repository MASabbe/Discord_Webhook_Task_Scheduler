import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  authCookieOptions,
  getBackendInternalUrl,
} from '@/lib/server-auth';

export async function POST(request: NextRequest) {
  let apiKey = '';
  try {
    const body = (await request.json()) as { apiKey?: unknown };
    apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  } catch {
    return NextResponse.json(
      { statusCode: 400, error: 'Bad Request', message: 'Invalid JSON request body' },
      { status: 400 },
    );
  }

  if (!apiKey) {
    return NextResponse.json(
      { statusCode: 400, error: 'Bad Request', message: 'API key is required' },
      { status: 400 },
    );
  }

  const backendUrl = `${getBackendInternalUrl()}/api/v1/dashboard/summary`;

  try {
    const verifyRes = await fetch(backendUrl, {
      method: 'GET',
      headers: {
        'X-API-Key': apiKey,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    if (verifyRes.status === 401) {
      return NextResponse.json(
        { statusCode: 401, error: 'Unauthorized', message: 'Invalid API key' },
        { status: 401 },
      );
    }

    if (!verifyRes.ok) {
      return NextResponse.json(
        {
          statusCode: 502,
          error: 'Bad Gateway',
          message: `Backend verification failed (HTTP ${verifyRes.status})`,
        },
        { status: 502 },
      );
    }

    const response = NextResponse.json({ authenticated: true }, { status: 200 });
    response.cookies.set(AUTH_COOKIE_NAME, apiKey, authCookieOptions());
    return response;
  } catch {
    return NextResponse.json(
      {
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Unable to reach backend API server',
      },
      { status: 503 },
    );
  }
}

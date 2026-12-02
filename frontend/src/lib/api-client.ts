import type { ApiErrorResponse } from '@/types';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly details?: string[];

  constructor(payload: ApiErrorResponse) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.statusCode = payload.statusCode;
    this.error = payload.error;
    this.details = payload.details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

/**
 * Client-side API helper targeting the Next.js BFF proxy (`/api/v1/*`).
 * Never attaches or touches any API key in browser code.
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const response = await fetch(`/api/v1${normalizedPath}`, {
    ...rest,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });

  if (response.status === 401 && typeof window !== 'undefined') {
    window.location.href = '/login';
    throw new ApiClientError({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Session expired. Redirecting to login.',
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const data: unknown = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errPayload = (data ?? {}) as Partial<ApiErrorResponse>;
    throw new ApiClientError({
      statusCode: errPayload.statusCode ?? response.status,
      error: errPayload.error ?? response.statusText,
      message: errPayload.message ?? 'Request failed',
      details: errPayload.details,
    });
  }

  return data as T;
}

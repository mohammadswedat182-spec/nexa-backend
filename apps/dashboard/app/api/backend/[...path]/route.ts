import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const API_BASE = (process.env.NEXA_API_URL ?? 'http://localhost:3001/api/v1').replace(/\/$/, '');
const ACCESS_COOKIE = 'nexa_access';
const REFRESH_COOKIE = 'nexa_refresh';
type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };
function cookieOptions(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge };
}

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const endpoint = path.join('/');
  const jar = await cookies();
  let access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  const isAuthIssue = endpoint === 'auth/login' || endpoint === 'auth/register';
  const isLogout = endpoint === 'auth/logout';
  const incomingType = request.headers.get('content-type') ?? '';
  const isMultipart = incomingType.includes('multipart/form-data');
  const body: string | FormData | undefined = request.method === 'GET' || request.method === 'HEAD'
    ? undefined : isMultipart ? await request.formData() : await request.text();

  const send = (token?: string) => fetch(`${API_BASE}/${endpoint}${request.nextUrl.search}`, {
    method: request.method,
    headers: {
      ...(body && !isMultipart ? { 'content-type': incomingType || 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body,
    cache: 'no-store',
  });

  let upstream: Response;
  if (isAuthIssue) {
    upstream = await fetch(`${API_BASE}/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : '{}', cache: 'no-store' });
  } else if (isLogout) {
    upstream = await fetch(`${API_BASE}/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh ?? '' }), cache: 'no-store' });
  } else {
    upstream = await send(access);
    if (upstream.status === 401 && refresh) {
      const renewed = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }), cache: 'no-store' });
      if (renewed.ok) {
        const tokens = await renewed.json() as Tokens;
        access = tokens.accessToken;
        jar.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(tokens.expiresIn));
        jar.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(30 * 24 * 60 * 60));
        upstream = await send(access);
      } else {
        jar.delete(ACCESS_COOKIE); jar.delete(REFRESH_COOKIE);
      }
    }
  }

  if (isAuthIssue && upstream.ok) {
    const tokens = await upstream.json() as Tokens & { user?: unknown };
    const response = NextResponse.json({ user: tokens.user }, { status: upstream.status });
    response.cookies.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(tokens.expiresIn));
    response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(30 * 24 * 60 * 60));
    return response;
  }
  const headers = new Headers();
  const contentType = upstream.headers.get('content-type');
  const disposition = upstream.headers.get('content-disposition');
  if (contentType) headers.set('content-type', contentType);
  if (disposition) headers.set('content-disposition', disposition);
  const response = new NextResponse(upstream.body, { status: upstream.status, headers });
  if (isLogout || upstream.status === 401) {
    response.cookies.delete(ACCESS_COOKIE); response.cookies.delete(REFRESH_COOKIE);
  }
  return response;
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;

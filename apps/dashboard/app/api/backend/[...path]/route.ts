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
  const isLogin = endpoint === 'auth/login' || endpoint === 'auth/register';
  const isRefresh = endpoint === 'auth/refresh';
  const isLogout = endpoint === 'auth/logout';

  const readBody = async () => {
    if (request.method === 'GET' || request.method === 'HEAD') return undefined;
    return await request.text();
  };
  const body = await readBody();

  const send = (token?: string) => fetch(`${API_BASE}/${endpoint}${request.nextUrl.search}`, {
    method: request.method,
    headers: {
      ...(body ? { 'content-type': request.headers.get('content-type') ?? 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body,
    cache: 'no-store',
  });

  let upstream: Response;
  if (isLogin || isRefresh) {
    upstream = await fetch(`${API_BASE}/${endpoint}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body ?? '{}',
      cache: 'no-store',
    });
  } else if (isLogout) {
    upstream = await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh ?? '' }),
      cache: 'no-store',
    });
  } else {
    upstream = await send(access);
    if (upstream.status === 401 && refresh) {
      const renewed = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
        cache: 'no-store',
      });
      if (renewed.ok) {
        const tokens = await renewed.json() as Tokens;
        access = tokens.accessToken;
        jar.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(tokens.expiresIn));
        jar.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(30 * 24 * 60 * 60));
        upstream = await send(access);
      } else {
        jar.delete(ACCESS_COOKIE);
        jar.delete(REFRESH_COOKIE);
      }
    }
  }

  const payload = await upstream.text();
  const response = new NextResponse(payload || null, {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
  });

  if (isLogin || isRefresh) {
    if (upstream.ok) {
      const tokens = JSON.parse(payload) as Tokens;
      response.cookies.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(tokens.expiresIn));
      response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(30 * 24 * 60 * 60));
      const safePayload = JSON.stringify({ user: (JSON.parse(payload) as { user?: unknown }).user });
      return new NextResponse(safePayload, { status: upstream.status, headers: { 'content-type': 'application/json' },
        headers: undefined as never });
    }
  }
  if (isLogout || upstream.status === 401) {
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
  }
  return response;
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;

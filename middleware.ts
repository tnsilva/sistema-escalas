import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { ROUTE_GATES, ROLE_LEVEL } from '@/lib/acl';

const AUTH_COOKIE = 'escala_auth';
const AUTH_SECRET = process.env.AUTH_SECRET || 'dev-secret-change-me';

const PUBLIC_PATHS = ['/login'];

function signToken(raw: string) {
  return crypto.createHmac('sha256', AUTH_SECRET).update(raw).digest('hex');
}

function decodeAuthCookie(value: string) {
  const [token, signature] = value.split('.');
  if (!token || !signature) return null;
  if (signToken(token) !== signature) return null;

  const [userId, role, exp] = token.split('|');
  if (!userId || !role || !exp) return null;
  if (Date.now() > Number(exp)) return null;

  return { userId, role };
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/api/backups/') ||
    pathname.startsWith('/api/reports/')
  ) {
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(AUTH_COOKIE)?.value;
  const auth = cookie ? decodeAuthCookie(cookie) : null;

  if (!auth) {
    const login = new URL('/login', req.url);
    login.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(login);
  }

  for (const gate of ROUTE_GATES) {
    if (pathname.startsWith(gate.prefix)) {
      const currentLevel = ROLE_LEVEL[auth.role as keyof typeof ROLE_LEVEL] || 0;
      if (currentLevel < ROLE_LEVEL[gate.minRole]) {
        return NextResponse.redirect(new URL('/dashboard?error=forbidden', req.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!.*\\..*).*)'],
};

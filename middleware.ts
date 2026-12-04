import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { ROUTE_GATES, ROLE_LEVEL } from '@/lib/acl';

const AUTH_COOKIE = 'escala_auth';
function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return process.env.NODE_ENV === 'production' ? null : 'dev-secret-change-me';
  }
  return secret;
}

const PUBLIC_PATHS = [
  '/',
  '/login',
  '/cadastro',
  '/recuperar-senha',
  '/api/webhooks/asaas',
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/sw.js',
  '/icon.svg',
];

function signToken(raw: string, secret: string) {
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

function decodeAuthCookie(value: string) {
  const secret = getAuthSecret();
  if (!secret) return null;
  const [token, signature] = value.split('.');
  if (!token || !signature) return null;
  const expected = signToken(token, secret);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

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

  if (
    PUBLIC_PATHS.some((p) =>
      p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`)
    )
  ) {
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

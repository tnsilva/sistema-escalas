import { NextResponse, type NextRequest } from 'next/server';
import {
  checkRateLimit,
  getClientIpFromHeaders,
  isBlockedScannerPath,
  sanitizeRedirectPath,
} from '@/lib/security';

const PRIVATE_PREFIXES = [
  '/dashboard',
  '/escalas',
  '/colaboradores',
  '/funcionarias',
  '/configuracoes',
  '/usuarios',
  '/unidades',
  '/trocas',
  '/relatorios',
  '/minha-escala',
  '/assinatura',
  '/backoffice',
  '/disponibilidade',
  '/equilibrio',
  '/funcionamento',
  '/jornadas',
  '/regras',
  '/cobertura',
  '/cenarios',
  '/historico',
  '/assistente',
];

function buildCspHeader(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isProd ? [] : ["'unsafe-eval'"]),
    'https://www.googletagmanager.com',
    'https://www.google-analytics.com',
  ].join(' ');

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://www.google-analytics.com https://www.googletagmanager.com",
    "font-src 'self' data:",
    "connect-src 'self' https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com https://www.googletagmanager.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set('Content-Security-Policy', buildCspHeader());
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.headers.set('X-DNS-Prefetch-Control', 'off');
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (process.env.NODE_ENV === 'production') {
    res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return res;
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isBlockedScannerPath(pathname)) {
    return applySecurityHeaders(new NextResponse('Not Found', { status: 404 }));
  }

  const ip = getClientIpFromHeaders(request.headers);

  // Rate limit auth POST endpoints and API routes
  if (
    request.method === 'POST' &&
    (pathname === '/login' || pathname === '/cadastro' || pathname === '/recuperar-senha')
  ) {
    const limit = checkRateLimit(`mw:auth:${ip}:${pathname}`, 30, 60 * 1000);
    if (!limit.allowed) {
      return applySecurityHeaders(
        new NextResponse('Muitas requisições. Tente novamente em instantes.', {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        })
      );
    }
  }

  // Server Actions are POST requests on page paths rather than /api routes.
  if (request.method === 'POST' && !pathname.startsWith('/api/')) {
    const limit = checkRateLimit(`mw:post:${ip}`, 120, 60 * 1000);
    if (!limit.allowed) {
      return applySecurityHeaders(
        new NextResponse('Limite de operações excedido. Tente novamente em instantes.', {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        })
      );
    }
  }

  if (pathname.startsWith('/api/')) {
    const contentLength = Number(request.headers.get('content-length') || 0);
    const maxBytes = pathname.startsWith('/api/backups') ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
    if (contentLength > maxBytes) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Payload muito grande.' }, { status: 413 })
      );
    }

    const isExternalCallback =
      pathname.startsWith('/api/webhooks/') || pathname.startsWith('/api/jobs/');

    if (!isExternalCallback && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      const origin = request.headers.get('origin');
      const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host) {
            return applySecurityHeaders(
              NextResponse.json({ error: 'Origem da requisição não autorizada.' }, { status: 403 })
            );
          }
        } catch {
          return applySecurityHeaders(
            NextResponse.json({ error: 'Cabeçalho Origin inválido.' }, { status: 403 })
          );
        }
      }
    }

    const apiLimit = checkRateLimit(`mw:api:${ip}`, 120, 60 * 1000);
    if (!apiLimit.allowed) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: 'Limite de requisições excedido.' },
          { status: 429, headers: { 'Retry-After': String(apiLimit.retryAfterSeconds) } }
        )
      );
    }
  }

  // Perimeter auth check for private dashboard routes
  const isPrivateRoute = PRIVATE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isPrivateRoute) {
    const authCookie = request.cookies.get('escala_auth')?.value;
    if (!authCookie) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      const safeTarget = sanitizeRedirectPath(`${pathname}${search}`, '/dashboard');
      loginUrl.search = `?redirectTo=${encodeURIComponent(safeTarget)}`;
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|images/|manifest.webmanifest|sw.js|robots.txt|sitemap.xml|google.*\\.html).*)',
  ],
};

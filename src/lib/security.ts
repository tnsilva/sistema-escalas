type RateEntry = {
  count: number;
  resetAt: number;
};

const RATE_STORE_KEY = '__mogesca_rate_limit_store__';

function getRateStore(): Map<string, RateEntry> {
  const g = globalThis as unknown as Record<string, Map<string, RateEntry> | undefined>;
  if (!g[RATE_STORE_KEY]) {
    g[RATE_STORE_KEY] = new Map<string, RateEntry>();
  }
  return g[RATE_STORE_KEY]!;
}

/**
 * In-memory fixed-window rate limiter with bounded size to prevent memory leaks.
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const store = getRateStore();
  const now = Date.now();

  if (store.size > 5000) {
    store.forEach((entry, k) => {
      if (entry.resetAt <= now) store.delete(k);
    });
  }

  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (current.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - current.count),
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

export function resetRateLimit(key: string) {
  getRateStore().delete(key);
}

export function getClientIpFromHeaders(headerGetter: { get(name: string): string | null }): string {
  const flyIp = headerGetter.get('fly-client-ip');
  if (flyIp) return flyIp.trim();

  const forwarded = headerGetter.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = headerGetter.get('x-real-ip');
  if (realIp) return realIp.trim();

  return 'unknown';
}

/**
 * Prevents open-redirect vulnerabilities on post-login/auth redirects.
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  const value = String(raw || '').trim();
  if (!value) return fallback;
  if (!value.startsWith('/')) return fallback;
  if (value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\r\n\0]/.test(value)) return fallback;
  if (/^\/[a-zA-Z]+:/.test(value)) return fallback;
  return value;
}

/**
 * Neutralizes CSV / Excel formula injection (=, +, -, @, tab, CR).
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

const BLOCKED_SCANNER_PATTERNS = [
  /\.env(\.|$)/i,
  /\.git(\/|$)/i,
  /\.svn(\/|$)/i,
  /\.htaccess$/i,
  /\.htpasswd$/i,
  /\.php$/i,
  /\.asp$/i,
  /\.aspx$/i,
  /\.jsp$/i,
  /\/wp-admin(\/|$)/i,
  /\/wp-login/i,
  /\/wp-content/i,
  /\/xmlrpc\.php/i,
  /\/phpmyadmin/i,
  /\/cgi-bin(\/|$)/i,
  /\.\.[/\\]/,
];

export function isBlockedScannerPath(pathname: string): boolean {
  return BLOCKED_SCANNER_PATTERNS.some((re) => re.test(pathname));
}

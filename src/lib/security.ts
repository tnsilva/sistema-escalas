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
    // Keep attacker-controlled IP/key churn from growing the process heap forever.
    while (store.size > 10_000) {
      const oldest = store.keys().next().value;
      if (oldest === undefined) break;
      store.delete(oldest);
    }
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

  // Forwarding headers are client-controlled unless the deployment proxy
  // guarantees that it overwrites them. Fly provides fly-client-ip above.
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

const CONCURRENCY_STORE_KEY = '__mogesca_concurrency_store__';

function getConcurrencyStore(): Map<string, number> {
  const g = globalThis as unknown as Record<string, Map<string, number> | undefined>;
  if (!g[CONCURRENCY_STORE_KEY]) {
    g[CONCURRENCY_STORE_KEY] = new Map<string, number>();
  }
  return g[CONCURRENCY_STORE_KEY]!;
}

/**
 * Limits simultaneous execution of CPU/IO-heavy operations to prevent server overload.
 */
export async function withConcurrencyLimit<T>(
  key: string,
  maxConcurrent: number,
  fn: () => Promise<T>
): Promise<T> {
  const store = getConcurrencyStore();
  const active = store.get(key) || 0;
  if (active >= maxConcurrent) {
    throw new Error('Muitas operações simultâneas em andamento. Aguarde alguns segundos e tente novamente.');
  }
  store.set(key, active + 1);
  try {
    return await fn();
  } finally {
    const next = (store.get(key) || 1) - 1;
    if (next <= 0) {
      store.delete(key);
    } else {
      store.set(key, next);
    }
  }
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim());
}

export function isValidCpfCnpj(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    if (/^(\d)\1{10}$/.test(digits)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
    let check1 = (sum * 10) % 11;
    if (check1 === 10) check1 = 0;
    if (check1 !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
    let check2 = (sum * 10) % 11;
    if (check2 === 10) check2 = 0;
    return check2 === Number(digits[10]);
  }

  if (digits.length === 14) {
    if (/^(\d)\1{13}$/.test(digits)) return false;
    const calc = (len: number) => {
      const weights =
        len === 12
          ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
          : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      let sum = 0;
      for (let i = 0; i < len; i++) sum += Number(digits[i]) * weights[i];
      const mod = sum % 11;
      return mod < 2 ? 0 : 11 - mod;
    };
    return calc(12) === Number(digits[12]) && calc(13) === Number(digits[13]);
  }

  return false;
}

export function sanitizeAsaasInvoiceUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    if (u.hostname === 'asaas.com' || u.hostname.endsWith('.asaas.com')) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

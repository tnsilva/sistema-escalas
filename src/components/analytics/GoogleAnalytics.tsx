'use client';

import { Suspense, useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const GA_ID = process.env.NEXT_PUBLIC_GA_ID || 'G-BE4PEYVJF8';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local')
  );
}

function canTrackInBrowser(): boolean {
  if (!IS_PRODUCTION || !GA_ID || typeof window === 'undefined') return false;
  return !isLocalHost(window.location.hostname);
}

export function trackEvent(action: string, params?: Record<string, string | number | boolean>) {
  if (!canTrackInBrowser()) return;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag === 'function') {
    gtag('event', action, params || {});
  }
}

function RouteChangeTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (!canTrackInBrowser()) return;

    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    if (typeof gtag === 'function') {
      const query = searchParams?.toString();
      const pagePath = query ? `${pathname}?${query}` : pathname;
      gtag('config', GA_ID, { page_path: pagePath });
    }
  }, [pathname, searchParams]);

  return null;
}

export function GoogleAnalytics() {
  if (!IS_PRODUCTION || !GA_ID) return null;

  return (
    <>
      <script async src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} />
      <script
        id="ga4-init"
        dangerouslySetInnerHTML={{
          __html: `
            (function() {
              var h = (window.location && window.location.hostname || '').toLowerCase();
              var isLocal = !h || h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h.slice(-6) === '.local';
              if (isLocal) {
                window['ga-disable-${GA_ID}'] = true;
                return;
              }
              window.dataLayer = window.dataLayer || [];
              window.gtag = function gtag(){window.dataLayer.push(arguments);};
              window.gtag('js', new Date());
              window.gtag('config', '${GA_ID}', { page_path: window.location.pathname });
            })();
          `,
        }}
      />
      <Suspense fallback={null}>
        <RouteChangeTracker />
      </Suspense>
    </>
  );
}

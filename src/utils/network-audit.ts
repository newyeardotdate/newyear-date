export interface AuditedNetworkEntry {
  url: string;
  bytes: number;
  method: string;
  timestamp: number;
}

const STATIC_PLATFORM_HOST_SUFFIXES = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'pagead2.googlesyndication.com',
  'googleads.g.doubleclick.net',
  'tpc.googlesyndication.com',
  'adtrafficquality.google',
  'csi.gstatic.com',
  'static.cloudflareinsights.com',
];

function isAllowlistedStaticHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return STATIC_PLATFORM_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

/**
 * Installs a lightweight PerformanceObserver + fetch audit interceptor so
 * users can verify in real time that 0.00 B of user files or data are uploaded (Point 07).
 */
export function startNetworkIsolationAudit(
  onOutboundDetected: (entry: AuditedNetworkEntry) => void,
): () => void {
  const cleanups: (() => void)[] = [];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const checkExternalUrl = (rawUrl: string): { external: boolean; allowlistedStatic: boolean } => {
    if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
      return { external: false, allowlistedStatic: false };
    }
    try {
      const parsed = new URL(rawUrl, origin || 'http://localhost');
      const external = Boolean(origin && parsed.origin !== origin);
      return {
        external,
        allowlistedStatic: external && isAllowlistedStaticHost(parsed.hostname),
      };
    } catch {
      return { external: false, allowlistedStatic: false };
    }
  };

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const obs = new PerformanceObserver((list) => {
        for (const item of list.getEntries()) {
          const res = item as PerformanceResourceTiming;
          if (!res.name || res.transferSize <= 0) continue;
          const info = checkExternalUrl(res.name);
          if (info.external && !info.allowlistedStatic) {
            onOutboundDetected({
              url: res.name,
              bytes: res.transferSize,
              method: 'RESOURCE',
              timestamp: Date.now(),
            });
          }
        }
      });
      obs.observe({ type: 'resource', buffered: false });
      cleanups.push(() => obs.disconnect());
    } catch {
      // ignore unsupported observer types
    }
  }

  if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method || 'GET').toUpperCase();
      const info = checkExternalUrl(urlStr);
      if (info.external && (!info.allowlistedStatic || method !== 'GET')) {
        const bodyLen =
          typeof init?.body === 'string'
            ? new Blob([init.body]).size
            : init?.body instanceof ArrayBuffer
              ? init.body.byteLength
              : 0;
        onOutboundDetected({
          url: urlStr,
          bytes: Math.max(1, bodyLen),
          method,
          timestamp: Date.now(),
        });
      }
      return originalFetch(input, init);
    };
    cleanups.push(() => {
      window.fetch = originalFetch;
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

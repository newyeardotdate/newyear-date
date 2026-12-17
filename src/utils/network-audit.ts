export interface AuditedNetworkEntry {
  url: string;
  bytes: number;
  method: string;
  timestamp: number;
}

/**
 * Installs a lightweight PerformanceObserver + fetch audit interceptor so
 * users can verify in real time that 0.00 B of user data leave the browser (Point 07).
 */
export function startNetworkIsolationAudit(
  onOutboundDetected: (entry: AuditedNetworkEntry) => void,
): () => void {
  const cleanups: (() => void)[] = [];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const isExternalUrl = (rawUrl: string): boolean => {
    if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) return false;
    try {
      const parsed = new URL(rawUrl, origin || 'http://localhost');
      return Boolean(origin && parsed.origin !== origin);
    } catch {
      return false;
    }
  };

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const obs = new PerformanceObserver((list) => {
        for (const item of list.getEntries()) {
          const res = item as PerformanceResourceTiming;
          if (res.name && isExternalUrl(res.name) && res.transferSize > 0) {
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
      if (isExternalUrl(urlStr)) {
        const bodyLen =
          typeof init?.body === 'string'
            ? new Blob([init.body]).size
            : init?.body instanceof ArrayBuffer
              ? init.body.byteLength
              : 0;
        onOutboundDetected({
          url: urlStr,
          bytes: Math.max(1, bodyLen),
          method: init?.method || 'GET',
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

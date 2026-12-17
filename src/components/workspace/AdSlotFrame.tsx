import React from 'react';

interface AdSlotFrameProps {
  slotId?: string;
  label?: string;
  /** Keep third-party ad network frames disabled by default so 0.00 Bytes Sent holds strictly. */
  enabled?: boolean;
  sponsorHref?: string;
  sponsorTitle?: string;
  sponsorBody?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHref(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return '/features';
}

/**
 * Sandboxed iframe-isolated sponsor / ad container (Point 89 / 94).
 * Uses strict `sandbox` isolation (`allow-popups`) with zero access to parent DOM,
 * IndexedDB, or dropped local files.
 */
export const AdSlotFrame: React.FC<AdSlotFrameProps> = ({
  slotId = 'studio-sponsor-slot',
  label = 'Privacy-First Architecture · Zero Trackers',
  enabled = false,
  sponsorHref = '/features',
  sponsorTitle = '100% Local WebGPU & WASM Studio',
  sponsorBody = 'Built with zero server compute. Files never leave your browser tab.',
}) => {
  const safeHref = sanitizeHref(sponsorHref);
  if (!enabled) {
    return (
      <aside
        data-ad-slot={slotId}
        aria-label="Isolated workspace notice"
        style={{
          padding: '12px 14px',
          borderRadius: 12,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
          {label}
        </div>
        <a
          href={safeHref}
          style={{
            fontSize: '0.8rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            textDecoration: 'none',
          }}
        >
          {sponsorTitle} →
        </a>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          {sponsorBody}
        </div>
      </aside>
    );
  }

  const safeDoc = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;padding:10px;font-family:system-ui,sans-serif;background:#f5f5f7;color:#1d1d1f;font-size:12px;}
a{color:#b91c2b;font-weight:700;text-decoration:none;}
</style></head>
<body>
<div>${escapeHtml(label)}</div>
<a href="${escapeHtml(safeHref)}" target="_top" rel="noopener noreferrer">${escapeHtml(sponsorTitle)}</a>
<div>${escapeHtml(sponsorBody)}</div>
</body></html>`;

  return (
    <iframe
      title={`Isolated slot ${slotId}`}
      data-ad-slot={slotId}
      sandbox="allow-popups allow-top-navigation-by-user-activation"
      referrerPolicy="no-referrer"
      loading="lazy"
      srcDoc={safeDoc}
      style={{
        width: '100%',
        height: 92,
        border: '1px solid var(--border-subtle)',
        borderRadius: 12,
        background: 'var(--bg-elevated)',
      }}
    />
  );
};

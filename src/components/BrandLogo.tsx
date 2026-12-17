import React, { useId } from 'react';

export interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

/**
 * Modular Twin-Slate Fresh Layer emblem for newyear.date.
 * Matches the studio hairline bento cards (#AAAAAA back slate shifting into crisp ink foreground slate).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 24,
  showWordmark = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gAlloy = `ny-slate-bar-${uid}`;
  const gCut = `ny-slate-cut-${uid}`;

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: Math.max(8, Math.round(size * 0.36)),
        lineHeight: 1.35,
        userSelect: 'none',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <defs>
          <linearGradient id={gAlloy} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F25F6C" />
            <stop offset="50%" stopColor="#D62436" />
            <stop offset="100%" stopColor="#9B1220" />
          </linearGradient>
          <mask id={gCut}>
            <rect width="24" height="24" fill="white" />
            <rect x="6.8" y="6.8" width="15.4" height="15.4" rx="4.4" fill="black" />
          </mask>
        </defs>

        {/* Back layer: messy previous file in muted #AAAAAA hairline, masked behind foreground slate */}
        <rect
          x="2.75"
          y="2.75"
          width="12.5"
          height="12.5"
          rx="3.2"
          stroke="var(--logo-muted, #AAAAAA)"
          strokeWidth="1.75"
          mask={`url(#${gCut})`}
        />

        {/* Front layer: crisp fresh modular slate */}
        <rect
          x="8.25"
          y="8.25"
          width="12.75"
          height="12.75"
          rx="3.5"
          fill="var(--text-primary, #1D1D1F)"
        />

        {/* Clean contrasting bar centered inside front slate with metallic red accent */}
        <rect
          x="11.4"
          y="13.6"
          width="6.5"
          height="2.1"
          rx="1.05"
          fill={`url(#${gAlloy})`}
        />
      </svg>

      {showWordmark && (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            fontSize: `${Math.max(15, Math.round(size * 0.72))}px`,
          }}
        >
          <span
            style={{
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
              fontWeight: 700,
              letterSpacing: '-0.03em',
              color: 'var(--text-primary, #1D1D1F)',
            }}
          >
            newyear
          </span>
          <span
            style={{
              color: 'var(--crimson-text, #B91C2B)',
              fontWeight: 800,
              paddingInline: '0.5px',
            }}
          >
            .
          </span>
          <span
            className="mono"
            style={{
              fontWeight: 600,
              letterSpacing: '-0.01em',
              color: 'var(--crimson-text, #B91C2B)',
              backgroundImage: 'var(--crimson-metallic)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              padding: '0.12em 0.06em 0.18em 0',
              margin: '-0.12em 0 -0.18em',
            }}
          >
            date
          </span>
        </span>
      )}
    </span>
  );
};

import React from 'react';
import type { CategoryId } from '@/registry/tools.manifest';

export interface IconProps {
  size?: number;
  className?: string;
  color?: string;
  filled?: boolean;
}

const baseProps = (size: number, color = 'currentColor') => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: color,
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

/** Clean FORGE Page-Tab Monogram */
export const AtelierMarkIcon: React.FC<IconProps> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="var(--accent)" />
    <path d="M8.5 7.5H16M8.5 7.5V16.5M8.5 12H14" stroke="var(--accent-fg)" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const StudioHomeIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M4 10.5L12 4L20 10.5V19C20 19.8 19.3 20.5 18.5 20.5H5.5C4.7 20.5 4 19.8 4 19V10.5Z" />
    <path d="M9.5 20.5V14H14.5V20.5" />
  </svg>
);

export const CatalogGridIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </svg>
);

export const FolderDrawerIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M3.5 7C3.5 5.9 4.4 5 5.5 5H9.6L11.5 7.2H18.5C19.6 7.2 20.5 8.1 20.5 9.2V17.5C20.5 18.6 19.6 19.5 18.5 19.5H5.5C4.4 19.5 3.5 18.6 3.5 17.5V7Z" />
  </svg>
);

export const PipelineBridgeIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <rect x="3.5" y="5.5" width="5" height="5" rx="1.2" />
    <rect x="15.5" y="13.5" width="5" height="5" rx="1.2" />
    <path d="M8.5 8H12C13.7 8 15 9.3 15 11V16H15.5" />
  </svg>
);

export const BookmarkStarIcon: React.FC<IconProps> = ({ size = 18, color, filled }) => (
  <svg {...baseProps(size, color)}>
    <path
      d="M6.5 4.5H17.5C18.3 4.5 19 5.2 19 6V19.5L12 15.2L5 19.5V6C5 5.2 5.7 4.5 6.5 4.5Z"
      fill={filled ? 'var(--warning)' : 'none'}
      stroke={filled ? 'var(--warning)' : color || 'currentColor'}
    />
  </svg>
);

export const HistoryClockIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 7.8V12.2L15 14" />
  </svg>
);

export const GuideCompassIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.6 9.5C9.9 8.4 10.9 7.8 12.1 7.8C13.5 7.8 14.5 8.7 14.5 9.9C14.5 11 13.7 11.6 12.6 12.1C12.1 12.4 11.9 12.8 11.9 13.5V14" />
    <circle cx="12" cy="16.8" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

export const VaultSealIcon: React.FC<IconProps> = ({ size = 18, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M12 3.5L19 6.5V11.8C19 16.2 15.9 19.4 12 20.5C8.1 19.4 5 16.2 5 11.8V6.5L12 3.5Z" />
    <path d="M9.5 12.2L11.2 13.9L14.8 10.3" />
  </svg>
);

export const SearchLensIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="M15.6 15.6L19.8 19.8" />
  </svg>
);

export const UploadTrayIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M12 15V4.8M12 4.8L8.2 8.6M12 4.8L15.8 8.6" />
    <path d="M4.5 14.5V17.5C4.5 18.6 5.4 19.5 6.5 19.5H17.5C18.6 19.5 19.5 18.6 19.5 17.5V14.5" />
  </svg>
);

export const DownloadTrayIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M12 4.8V15M12 15L8.2 11.2M12 15L15.8 11.2" />
    <path d="M4.5 14.5V17.5C4.5 18.6 5.4 19.5 6.5 19.5H17.5C18.6 19.5 19.5 18.6 19.5 17.5V14.5" />
  </svg>
);

export const VibeFlowIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M4.2 13.8C4.2 8.2 8.2 4.4 13.6 4.4C16.5 4.4 18.8 5.8 19.8 8.2L15.4 11.4" />
    <path d="M19.8 10.2C19.8 15.8 15.8 19.6 10.4 19.6C7.5 19.6 5.2 18.2 4.2 15.8L8.6 12.6" />
    <path d="M12 10.1L13.9 12L12 13.9L10.1 12Z" fill="currentColor" stroke="none" />
  </svg>
);

export const PasteClipboardIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <rect x="6" y="5.5" width="12" height="15" rx="2" />
    <rect x="9" y="3.5" width="6" height="3" rx="1" />
    <path d="M9.5 11.5H14.5M9.5 15H13" />
  </svg>
);

export const PrivacyLockIcon: React.FC<IconProps> = ({ size = 13, color }) => (
  <svg {...baseProps(size, color)}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
    <path d="M8.5 10.5V7.5C8.5 5.6 10.1 4 12 4C13.9 4 15.5 5.6 15.5 7.5V10.5" />
  </svg>
);

export const TuneSlidersIcon: React.FC<IconProps> = ({ size = 14, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M4.5 7.5H19.5M4.5 16.5H19.5" />
    <circle cx="9" cy="7.5" r="2" fill="var(--bg-surface)" />
    <circle cx="15" cy="16.5" r="2" fill="var(--bg-surface)" />
  </svg>
);

export const RunPlayIcon: React.FC<IconProps> = ({ size = 14, color }) => (
  <svg {...baseProps(size, color)}>
    <polygon points="7.5,5.5 18.5,12 7.5,18.5" fill="currentColor" fillOpacity="0.15" />
  </svg>
);

export const ThemeToggleIcon: React.FC<{ isLight: boolean; size?: number }> = ({ isLight, size = 16 }) => (
  <svg {...baseProps(size)}>
    {isLight ? (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3.5V5.2M12 18.8V20.5M3.5 12H5.2M18.8 12H20.5M6 6L7.2 7.2M16.8 16.8L18 18M18 6L16.8 7.2M7.2 16.8L6 18" />
      </>
    ) : (
      <path d="M19 14.2A7.2 7.2 0 0 1 9.8 5a7.2 7.2 0 1 0 9.2 9.2Z" />
    )}
  </svg>
);

export const PlusAddIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M12 5.5V18.5M5.5 12H18.5" />
  </svg>
);

export const CloseCrossIcon: React.FC<IconProps> = ({ size = 15, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
  </svg>
);

export const ArrowRightNavIcon: React.FC<IconProps> = ({ size = 14, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M5 12H18.5M13.5 7L18.5 12L13.5 17" />
  </svg>
);

export const ArrowLeftNavIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M19 12H5.5M10.5 7L5.5 12L10.5 17" />
  </svg>
);

export const TrashBinIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <path d="M5 7H19M9.5 4.5H14.5M7.5 7L8.3 18.5C8.4 19.3 9 19.8 9.8 19.8H14.2C15 19.8 15.6 19.3 15.7 18.5L16.5 7" />
  </svg>
);

export const RailCollapseIcon: React.FC<{ expanded: boolean; size?: number }> = ({ expanded, size = 18 }) => (
  <svg {...baseProps(size)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M9.5 4.5V19.5" />
    <path d={expanded ? 'M15.5 9.5L13 12L15.5 14.5' : 'M13.5 9.5L16 12L13.5 14.5'} />
  </svg>
);

export const PanelDockIcon: React.FC<IconProps> = ({ size = 16, color }) => (
  <svg {...baseProps(size, color)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M14.5 4.5V19.5" />
  </svg>
);

export const CopyDuplicateIcon: React.FC<IconProps> = ({ size = 14, color }) => (
  <svg {...baseProps(size, color)}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
    <path d="M5.5 15.5H4.8C4.1 15.5 3.5 14.9 3.5 14.2V4.8C3.5 4.1 4.1 3.5 4.8 3.5H14.2C14.9 3.5 15.5 4.1 15.5 4.8V5.5" />
  </svg>
);

export const CheckSealIcon: React.FC<IconProps> = ({ size = 14, color }) => (
  <svg {...baseProps(size, color)}>
    <circle cx="12" cy="12" r="8.2" stroke="var(--success)" />
    <path d="M8.5 12.2L10.8 14.5L15.6 9.6" stroke="var(--success)" />
  </svg>
);

export const TogglePillIcon: React.FC<{ enabled: boolean; size?: number }> = ({ enabled, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect
      x="3"
      y="7"
      width="18"
      height="10"
      rx="5"
      fill={enabled ? 'var(--success-soft)' : 'transparent'}
      stroke={enabled ? 'var(--success)' : 'var(--text-muted)'}
      strokeWidth="1.6"
    />
    <circle
      cx={enabled ? 16 : 8}
      cy="12"
      r="3"
      fill={enabled ? 'var(--success)' : 'var(--text-muted)'}
    />
  </svg>
);

/** Crisp physical-metaphor icons for every one of the 14 categories */
export const CategoryGlyph: React.FC<{ category: CategoryId; size?: number; color?: string }> = ({
  category,
  size = 16,
  color = 'currentColor',
}) => {
  switch (category) {
    case 'images':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <path d="M4.5 16.5L9.5 11.5L13.5 15.2L16 12.8L19.5 16.5" />
          <circle cx="15.5" cy="8.5" r="1.4" />
        </svg>
      );
    case 'pdf':
      return (
        <svg {...baseProps(size, color)}>
          <path d="M6.5 3.5H14.2L18.5 7.8V19.2C18.5 19.9 17.9 20.5 17.2 20.5H6.5C5.7 20.5 5 19.8 5 19V5C5 4.2 5.7 3.5 6.5 3.5Z" />
          <path d="M14 3.5V8H18.5M8.5 12.5H15.5M8.5 16H13" />
        </svg>
      );
    case 'developer':
      return (
        <svg {...baseProps(size, color)}>
          <path d="M8.5 8L4.5 12L8.5 16M15.5 8L19.5 12L15.5 16M13.2 6.5L10.8 17.5" />
        </svg>
      );
    case 'data':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="4" y="4.5" width="16" height="15" rx="2" />
          <path d="M4 9.5H20M4 14.5H20M10 9.5V19.5" />
        </svg>
      );
    case 'text':
      return (
        <svg {...baseProps(size, color)}>
          <path d="M4.5 6.5H19.5M4.5 11.5H16.5M4.5 16.5H13.5" />
        </svg>
      );
    case 'design':
      return (
        <svg {...baseProps(size, color)}>
          <circle cx="9.5" cy="9.5" r="4.8" />
          <rect x="10.5" y="10.5" width="9" height="9" rx="1.8" />
        </svg>
      );
    case 'media':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <polygon points="10.2,9 15.8,12 10.2,15" />
        </svg>
      );
    case 'utilities':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="5.5" y="3.5" width="13" height="17" rx="2" />
          <path d="M8.5 7.5H15.5M8.5 12H10.5M13.5 12H15.5M8.5 15.5H10.5M13.5 15.5H15.5" />
        </svg>
      );
    case 'business':
      return (
        <svg {...baseProps(size, color)}>
          <path d="M6 4.5H18V19.5L15 17.5L12 19.5L9 17.5L6 19.5V4.5Z" />
          <path d="M9 9.5H15M9 13H13" />
        </svg>
      );
    case 'social':
      return (
        <svg {...baseProps(size, color)}>
          <circle cx="6.5" cy="12" r="2.2" />
          <circle cx="17.2" cy="6.8" r="2.2" />
          <circle cx="17.2" cy="17.2" r="2.2" />
          <path d="M8.7 10.9L15 7.9M8.7 13.1L15 16.1" />
        </svg>
      );
    case 'security':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="5" y="10" width="14" height="10" rx="2" />
          <path d="M8.5 10V7.5C8.5 5.6 10.1 4 12 4C13.9 4 15.5 5.6 15.5 7.5V10" />
        </svg>
      );
    case 'files':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="4" y="4.5" width="16" height="4.5" rx="1.2" />
          <path d="M5.5 9V18C5.5 19.1 6.4 20 7.5 20H16.5C17.6 20 18.5 19.1 18.5 18V9" />
          <path d="M10 13.5H14" />
        </svg>
      );
    case 'career':
      return (
        <svg {...baseProps(size, color)}>
          <rect x="3.5" y="7.5" width="17" height="12" rx="2" />
          <path d="M9 7.5V5.5C9 4.7 9.7 4 10.5 4H13.5C14.3 4 15 4.7 15 5.5V7.5M3.5 12.5H20.5" />
        </svg>
      );
    case 'recipes':
      return (
        <svg {...baseProps(size, color)}>
          <path d="M5 7.5H19M5 12H15M5 16.5H19" />
          <path d="M16 10L19 12L16 14" />
        </svg>
      );
  }
};

export const MilestoneBadgeIcon: React.FC<{ badgeId: string; unlocked: boolean; size?: number }> = ({
  badgeId,
  unlocked,
  size = 24,
}) => {
  const stroke = unlocked ? 'var(--accent)' : 'var(--text-muted)';
  const fill = unlocked ? 'var(--accent-soft)' : 'transparent';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12,2.5 20,7 20,17 12,21.5 4,17 4,7" fill={fill} />
      {badgeId === 'exif-ninja' && <path d="M8.5 12.2L11 14.5L15.8 9.6" />}
      {badgeId === 'zero-server-hero' && <path d="M12 7.5V16.5M8.5 11L12 7.5L15.5 11" />}
      {badgeId === 'sheet-tamer' && <path d="M8 9.5H16M8 12.5H16M8 15.5H12.5" />}
      {badgeId === 'pipeline-architect' && <path d="M8.5 9H15.5M15.5 9V15M15.5 15H8.5" />}
      {badgeId === 'first-spark' && <path d="M9 12.5L11 14.5L15.5 9.5" />}
    </svg>
  );
};

export const FreezeShieldIcon: React.FC<{ active: boolean; size?: number }> = ({ active, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={active ? 'var(--accent)' : 'var(--text-muted)'} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.5L18.5 6.2V11.8C18.5 16 15.6 19.2 12 20.5C8.4 19.2 5.5 16 5.5 11.8V6.2L12 3.5Z" fill={active ? 'var(--accent-soft)' : 'none'} />
    <path d="M12 8V16M8.5 10L15.5 14M15.5 10L8.5 14" />
  </svg>
);

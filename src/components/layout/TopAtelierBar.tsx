import React, { useMemo, useRef, useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { InstallAction } from '@/components/InstallAction';
import {
  BookmarkStarIcon,
  CategoryGlyph,
  FolderDrawerIcon,
  GuideCompassIcon,
  PanelDockIcon,
  PlusAddIcon,
  PrivacyLockIcon,
  SearchLensIcon,
  ThemeToggleIcon,
  VaultSealIcon,
} from '@/components/icons/AtelierIcons';
import { useFullscreen } from '@/hooks/useFullscreen';
import { ONLINE_REQUIRED_MESSAGE, useOnlineStatus } from '@/hooks/useOnlineStatus';
import { CATEGORIES_META, TOOLS_MANIFEST } from '@/registry/tools.manifest';
import { smartSearchForBeginners } from '@/registry/problem-matcher';
import { useWorkspaceStore } from '@/state/workspace.store';

const FullscreenGlyph: React.FC<{ active: boolean; size?: number }> = ({ active, size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {active ? (
      <>
        <path d="M9 4v5H4" />
        <path d="M15 4v5h5" />
        <path d="M9 20v-5H4" />
        <path d="M15 20v-5h5" />
      </>
    ) : (
      <>
        <path d="M4 9V4h5" />
        <path d="M20 9V4h-5" />
        <path d="M4 15v5h5" />
        <path d="M20 15v5h-5" />
      </>
    )}
  </svg>
);

export const TopAtelierBar: React.FC = () => {
  const { isActive: isFullscreenActive, toggleFullscreen } = useFullscreen();
  const isOnline = useOnlineStatus();
  const activeStudioView = useWorkspaceStore((s) => s.activeStudioView);
  const activeDrawer = useWorkspaceStore((s) => s.activeDrawer);
  const favoriteIds = useWorkspaceStore((s) => s.favoriteIds);
  const telemetry = useWorkspaceStore((s) => s.telemetry);
  const hardware = useWorkspaceStore((s) => s.hardware);
  const theme = useWorkspaceStore((s) => s.theme);

  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const setActiveDrawer = useWorkspaceStore((s) => s.setActiveDrawer);
  const openSidePanel = useWorkspaceStore((s) => s.openSidePanel);
  const setTheme = useWorkspaceStore((s) => s.setTheme);
  const setCommandPaletteOpen = useWorkspaceStore((s) => s.setCommandPaletteOpen);
  const tourOpen = useWorkspaceStore((s) => s.tourOpen);
  const setTourOpen = useWorkspaceStore((s) => s.setTourOpen);
  const selectTool = useWorkspaceStore((s) => s.selectTool);

  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matches = useMemo(
    () => (query.trim() ? smartSearchForBeginners(query).slice(0, 7) : []),
    [query],
  );

  const cycleTheme = () => {
    setTheme(theme === 'frost-light' ? 'slate-dark' : 'frost-light');
  };

  return (
    <>
      {!isOnline && (
        <div className="offline-guard-banner" role="alert" aria-live="assertive">
          <span className="offline-guard-dot" aria-hidden="true" />
          <span>{ONLINE_REQUIRED_MESSAGE}</span>
        </div>
      )}
      <header className="studio-header">
      <div className="header-left">
        <a href="/" className="brand-mark" aria-label="newyear.date home">
          <BrandLogo size={22} />
        </a>

        <button
          type="button"
          className="telemetry-pill"
          data-tour="privacy"
          onClick={() => setActiveDrawer('rewards')}
          title={`Platform: ${hardware?.osLabel ?? 'Browser'} (${hardware?.deviceClass ?? 'desktop'}) · Nothing uploaded (${telemetry.outboundBytes} B outbound)`}
        >
          <span className="telemetry-dot" />
          <PrivacyLockIcon size={12} />
          <span>
            {hardware?.osLabel && (
              <span className="telemetry-os-prefix">{hardware.osLabel} · </span>
            )}
            {telemetry.outboundBytes === 0 ? (
              <>
                <span className="telemetry-short">0 B</span>
                <span className="telemetry-full-suffix">ytes Uploaded</span>
              </>
            ) : (
              `Outbound: ${telemetry.outboundBytes} B`
            )}
          </span>
        </button>
      </div>

      {/* Center Prominent Beginner-Friendly Search Bar */}
      <div className="header-search-wrap">
        <div className="header-search-box" data-tour="search">
          <SearchLensIcon size={15} />
          <input
            type="text"
            className="header-search-input"
            value={query}
            onFocus={() => {
              if (blurTimer.current) clearTimeout(blurTimer.current);
              setFocused(true);
            }}
            onBlur={() => {
              blurTimer.current = setTimeout(() => setFocused(false), 160);
            }}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches[0]) {
                selectTool(matches[0].id, matches[0].defaultParams);
                setQuery('');
                setFocused(false);
              }
            }}
            placeholder={`Search ${TOOLS_MANIFEST.length} tools (pdf, jpg, qr)...`}
            aria-label="Search tools or describe what you want to do"
          />
          <button
            type="button"
            className="kbd-hint"
            onClick={() => setCommandPaletteOpen(true)}
            title={`Open quick launcher (${hardware?.shortcutModifier ?? 'Ctrl'}+K)`}
            style={{ cursor: 'pointer' }}
          >
            {hardware?.shortcutModifier ?? 'Ctrl'} K
          </button>
        </div>

        {focused && matches.length > 0 && (
          <div className="search-dropdown" role="listbox" aria-label="Matching tools">
            {matches.map((tool) => {
              const cat = CATEGORIES_META.find((c) => c.id === tool.intentCategory);
              return (
                <button
                  key={tool.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectTool(tool.id, tool.defaultParams);
                    setQuery('');
                    setFocused(false);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <CategoryGlyph category={tool.intentCategory} size={15} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{tool.name}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {tool.tagline}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      flexShrink: 0,
                    }}
                  >
                    {cat?.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="header-right">
        <button
          type="button"
          className="icon-circle-btn desktop-header-action"
          aria-label="Choose a file from your computer"
          title="Open file"
          onClick={() => document.getElementById('forge-file-input')?.click()}
        >
          <PlusAddIcon size={16} />
        </button>

        <button
          type="button"
          className="icon-circle-btn"
          aria-pressed={activeStudioView === 'folders'}
          aria-label="Folders"
          title="My Folders"
          onClick={() => setActiveStudioView('folders')}
        >
          <FolderDrawerIcon size={16} />
        </button>

        <button
          type="button"
          className="icon-circle-btn desktop-header-action"
          aria-pressed={activeStudioView === 'favorites'}
          aria-label="Saved tools"
          title={`Saved (${favoriteIds.length})`}
          onClick={() => setActiveStudioView('favorites')}
        >
          <BookmarkStarIcon size={16} filled={favoriteIds.length > 0} />
        </button>

        <button
          type="button"
          className="pill-btn desktop-header-action"
          aria-pressed={activeDrawer === 'rewards'}
          onClick={() => setActiveDrawer('rewards')}
          title="Privacy & Progress Vault"
        >
          <VaultSealIcon size={15} />
          <span>Vault</span>
        </button>

        {activeDrawer === 'none' && (
          <button type="button" className="pill-btn desktop-header-action" data-tour="ai-desktop" onClick={openSidePanel}>
            <PanelDockIcon size={15} />
            <span>Local AI</span>
          </button>
        )}

        <InstallAction />

        <button
          type="button"
          className="pill-btn fullscreen-toggle-btn desktop-header-action"
          aria-pressed={isFullscreenActive}
          aria-label={isFullscreenActive ? 'Exit Full Screen' : 'Full Screen'}
          title={isFullscreenActive ? 'Exit Full Screen' : 'Full Screen'}
          onClick={() => void toggleFullscreen()}
        >
          <FullscreenGlyph active={isFullscreenActive} size={14} />
          <span className="fullscreen-label">{isFullscreenActive ? 'Exit Full Screen' : 'Full Screen'}</span>
        </button>

        <button
          type="button"
          className="icon-circle-btn"
          aria-pressed={tourOpen}
          aria-label="Open interactive Studio guide"
          title="Studio Hover Guide & Tutorial"
          onClick={() => setTourOpen(!tourOpen)}
        >
          <GuideCompassIcon size={16} />
        </button>

        <button
          type="button"
          className="icon-circle-btn"
          onClick={cycleTheme}
          aria-label={`Switch theme (current: ${theme})`}
          title={`Theme: ${theme === 'frost-light' ? 'Light Frosted Glass' : 'Dark Smoked Glass'}`}
        >
          <ThemeToggleIcon isLight={theme === 'frost-light'} size={16} />
        </button>
      </div>
    </header>
    </>
  );
};

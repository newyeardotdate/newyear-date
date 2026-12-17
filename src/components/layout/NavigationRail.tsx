import React from 'react';
import {
  BookmarkStarIcon,
  CatalogGridIcon,
  CategoryGlyph,
  CloseCrossIcon,
  FolderDrawerIcon,
  GuideCompassIcon,
  HistoryClockIcon,
  PipelineBridgeIcon,
  RailCollapseIcon,
  StudioHomeIcon,
  VibeFlowIcon,
  VaultSealIcon,
  TrashBinIcon,
} from '@/components/icons/AtelierIcons';
import { HUMAN_INTENT_PILLS, TOOLS_MANIFEST } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';

export const NavigationRail: React.FC = () => {
  const items = useWorkspaceStore((s) => s.items);
  const folders = useWorkspaceStore((s) => s.folders);
  const selectedIntent = useWorkspaceStore((s) => s.selectedIntent);
  const activeDrawer = useWorkspaceStore((s) => s.activeDrawer);
  const activeStudioView = useWorkspaceStore((s) => s.activeStudioView);
  const railExpanded = useWorkspaceStore((s) => s.railExpanded);
  const favoriteIds = useWorkspaceStore((s) => s.favoriteIds);
  const recentToolIds = useWorkspaceStore((s) => s.recentToolIds);

  const setSelectedIntent = useWorkspaceStore((s) => s.setSelectedIntent);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const toggleRail = useWorkspaceStore((s) => s.toggleRail);
  const setActiveDrawer = useWorkspaceStore((s) => s.setActiveDrawer);
  const clearWorkspace = useWorkspaceStore((s) => s.clearWorkspace);
  const removeItem = useWorkspaceStore((s) => s.removeItem);

  return (
    <nav
      className={`studio-rail ${railExpanded ? 'is-expanded' : ''}`}
      data-tour="nav-desktop"
      aria-label="Main navigation"
    >
      <div className="rail-group rail-group-main">
        <button
          type="button"
          className="rail-item"
          aria-current={activeStudioView === 'studio' ? 'page' : undefined}
          title="Home"
          onClick={() => {
            setSelectedIntent(null);
            setActiveStudioView('studio');
          }}
        >
          <StudioHomeIcon size={18} />
          <span className="rail-label">Home</span>
        </button>

        <button
          type="button"
          className="rail-item"
          aria-current={activeStudioView === 'tools' && selectedIntent === null ? 'page' : undefined}
          title={`All Tools & Studios (${TOOLS_MANIFEST.length})`}
          onClick={() => {
            setSelectedIntent(null);
            setActiveStudioView('tools');
          }}
        >
          <CatalogGridIcon size={18} />
          <span className="rail-label" style={{ justifyContent: 'space-between', flex: 1 }}>
            <span>Studios</span>
            <span className="mono rail-count" style={{ fontSize: '0.72rem', opacity: 0.7 }}>
              {TOOLS_MANIFEST.length}
            </span>
          </span>
        </button>

        <button
          type="button"
          className="rail-item"
          aria-current={activeStudioView === 'folders' ? 'page' : undefined}
          title={`My Folders & Projects (${folders.length})`}
          onClick={() => setActiveStudioView('folders')}
        >
          <FolderDrawerIcon size={18} />
          <span className="rail-label" style={{ justifyContent: 'space-between', flex: 1 }}>
            <span>Projects</span>
            <span className="mono rail-count" style={{ fontSize: '0.72rem', opacity: 0.7 }}>
              {folders.length}
            </span>
          </span>
        </button>

        <button
          type="button"
          className="rail-item"
          aria-current={activeStudioView === 'vibe' ? 'page' : undefined}
          title="Vibe Workflow (Prompt-to-Dashboard)"
          onClick={() => setActiveStudioView('vibe')}
        >
          <VibeFlowIcon size={18} />
          <span className="rail-label">Vibe AI</span>
        </button>

        <button
          type="button"
          className="rail-item"
          aria-pressed={activeDrawer === 'pipeline'}
          title="Multi-Step Recipes"
          onClick={() => setActiveDrawer('pipeline')}
        >
          <PipelineBridgeIcon size={18} />
          <span className="rail-label">Recipes</span>
        </button>

        <button
          type="button"
          className="rail-item"
          aria-current={activeStudioView === 'favorites' ? 'page' : undefined}
          title={`Saved Tools (${favoriteIds.length})`}
          onClick={() => setActiveStudioView('favorites')}
        >
          <BookmarkStarIcon size={18} filled={favoriteIds.length > 0} />
          <span className="rail-label" style={{ justifyContent: 'space-between', flex: 1 }}>
            <span>Saved</span>
            <span className="mono rail-count" style={{ fontSize: '0.72rem', opacity: 0.7 }}>
              {favoriteIds.length}
            </span>
          </span>
        </button>

        <button
          type="button"
          className="rail-item"
          aria-current={activeStudioView === 'recent' ? 'page' : undefined}
          title={`Recent (${recentToolIds.length})`}
          onClick={() => setActiveStudioView('recent')}
        >
          <HistoryClockIcon size={18} />
          <span className="rail-label" style={{ justifyContent: 'space-between', flex: 1 }}>
            <span>Recent</span>
            <span className="mono rail-count" style={{ fontSize: '0.72rem', opacity: 0.7 }}>
              {recentToolIds.length}
            </span>
          </span>
        </button>

        <button
          type="button"
          className="rail-item rail-mobile-only"
          aria-pressed={activeDrawer === 'ai'}
          title="Ask NewYear AI & GPU Rack"
          onClick={() => setActiveDrawer('ai')}
        >
          <GuideCompassIcon size={18} />
          <span className="rail-label">NewYear AI</span>
        </button>

        <button
          type="button"
          className="rail-item rail-mobile-only"
          aria-pressed={activeDrawer === 'rewards'}
          title="Privacy & Progress Vault"
          onClick={() => setActiveDrawer('rewards')}
        >
          <VaultSealIcon size={18} />
          <span className="rail-label">Vault</span>
        </button>

        {railExpanded && (
          <>
            <div className="rail-divider" />
            <div
              style={{
                padding: '2px 10px 4px',
                fontSize: '0.68rem',
                fontWeight: 700,
                color: 'var(--text-muted)',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
              }}
            >
              Categories ({HUMAN_INTENT_PILLS.length})
            </div>
            {HUMAN_INTENT_PILLS.map((cat) => {
              const isCatActive = activeStudioView === 'tools' && selectedIntent === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className="rail-item"
                  style={{ height: 34 }}
                  aria-pressed={isCatActive}
                  title={`${cat.label} (${cat.count})`}
                  onClick={() => {
                    setSelectedIntent(cat.id);
                    setActiveStudioView('tools');
                  }}
                >
                  <CategoryGlyph category={cat.id} size={16} />
                  <span className="rail-label" style={{ justifyContent: 'space-between', flex: 1, fontSize: '0.8rem' }}>
                    <span>{cat.shortLabel}</span>
                    <span className="mono rail-count" style={{ fontSize: '0.7rem', opacity: 0.7 }}>
                      {cat.count}
                    </span>
                  </span>
                </button>
              );
            })}
          </>
        )}

        {railExpanded && items.length > 0 && (
          <>
            <div className="rail-divider" />
            <div
              style={{
                padding: '4px 10px',
                fontSize: '0.68rem',
                fontWeight: 700,
                color: 'var(--text-muted)',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
              }}
            >
              Loaded Files ({items.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 4px' }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '5px 8px',
                    borderRadius: 8,
                    background: 'var(--bg-elevated)',
                    fontSize: '0.74rem',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.name}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeItem(item.id)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                    }}
                  >
                    <CloseCrossIcon size={12} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="rail-group" style={{ flexShrink: 0, paddingTop: 6 }}>
        {items.length > 0 && (
          <button
            type="button"
            className="rail-item"
            title="Clear loaded files"
            onClick={clearWorkspace}
          >
            <TrashBinIcon size={18} />
            {railExpanded && <span>Clear Files</span>}
          </button>
        )}

        <button
          type="button"
          className="rail-item rail-collapse-btn"
          aria-expanded={railExpanded}
          title={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
          onClick={toggleRail}
        >
          <RailCollapseIcon expanded={railExpanded} size={18} />
          <span className="rail-label">{railExpanded ? 'Collapse' : 'More'}</span>
        </button>
      </div>
    </nav>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftNavIcon,
  ArrowRightNavIcon,
  BookmarkStarIcon,
  CategoryGlyph,
  FolderDrawerIcon,
  SearchLensIcon,
} from '@/components/icons/AtelierIcons';
import {
  CATEGORIES_META,
  TOOLS_MANIFEST,
  TOOL_SUBGROUPS,
  getToolById,
  searchTools,
} from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';

export const ToolsCatalogView: React.FC = () => {
  const activeStudioView = useWorkspaceStore((s) => s.activeStudioView);
  const selectedIntent = useWorkspaceStore((s) => s.selectedIntent);
  const activeSubGroup = useWorkspaceStore((s) => s.activeSubGroup);
  const favoriteIds = useWorkspaceStore((s) => s.favoriteIds);
  const recentToolIds = useWorkspaceStore((s) => s.recentToolIds);
  const folders = useWorkspaceStore((s) => s.folders);
  const activeFolderId = useWorkspaceStore((s) => s.activeFolderId);

  const setSelectedIntent = useWorkspaceStore((s) => s.setSelectedIntent);
  const setActiveSubGroup = useWorkspaceStore((s) => s.setActiveSubGroup);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const toggleFavorite = useWorkspaceStore((s) => s.toggleFavorite);
  const toggleToolInFolder = useWorkspaceStore((s) => s.toggleToolInFolder);

  const [filterText, setFilterText] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  const activeFolder = folders.find((f) => f.id === activeFolderId) ?? folders[0];

  const baseList = useMemo(() => {
    if (activeStudioView === 'favorites') {
      return favoriteIds.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
    }
    if (activeStudioView === 'recent') {
      return recentToolIds.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
    }
    return searchTools(filterText, selectedIntent ?? 'all', activeSubGroup);
  }, [activeStudioView, favoriteIds, recentToolIds, filterText, selectedIntent, activeSubGroup]);

  const filteredTools = useMemo(() => {
    if ((activeStudioView === 'favorites' || activeStudioView === 'recent') && filterText.trim()) {
      const q = filterText.toLowerCase();
      return baseList.filter(
        (tool) => tool.name.toLowerCase().includes(q) || tool.tagline.toLowerCase().includes(q),
      );
    }
    return baseList;
  }, [baseList, activeStudioView, filterText]);

  const displayedTools = filteredTools.slice(0, visibleLimit);

  const headerTitle =
    activeStudioView === 'favorites'
      ? 'Saved Tools'
      : activeStudioView === 'recent'
        ? 'Recently Used Tools'
        : CATEGORIES_META.find((p) => p.id === selectedIntent)?.label ??
          `All ${TOOLS_MANIFEST.length} Local Tools`;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        overflowY: 'auto',
        padding: '8px 4px 24px',
        gap: 14,
      }}
    >
      {/* Header */}
      <div
        style={{
          width: '100%',
          maxWidth: 980,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="icon-circle-btn"
            aria-label="Back to Start Screen"
            onClick={() => {
              setSelectedIntent(null);
              setActiveStudioView('studio');
            }}
          >
            <ArrowLeftNavIcon size={16} />
          </button>
          <div>
            <h1 className="font-editorial" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 500 }}>
              {headerTitle}
            </h1>
            <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
              {filteredTools.length} tools ready to run privately on your device
            </div>
          </div>
        </div>

        {activeFolder && (
          <button
            type="button"
            className="pill-btn"
            onClick={() => setActiveStudioView('folders')}
          >
            <FolderDrawerIcon size={14} />
            <span>Active Folder: {activeFolder.name}</span>
          </button>
        )}
      </div>

      {/* Filter Input + Task Type Chips */}
      <div
        style={{
          width: '100%',
          maxWidth: 980,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            borderRadius: 12,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <SearchLensIcon size={15} />
          <input
            type="text"
            className="tools-filter-input"
            value={filterText}
            onChange={(e) => {
              setFilterText(e.target.value);
              setVisibleLimit(60);
            }}
            placeholder={`Search ${headerTitle.toLowerCase()} (e.g. "heic", "merge pdf", "qr", "invoice")...`}
            style={{
              flex: 1,
              minWidth: 0,
              background: 'transparent',
              border: 'none',
              color: 'var(--text-primary)',
              outline: 'none',
            }}
          />
        </div>

        {/* Mobile Canva-style category & collection carousel (hidden on desktop >= 901px where left rail shows categories) */}
        <div className="mobile-category-strip" role="tablist" aria-label="Tool categories and collections">
          <button
            type="button"
            className={activeStudioView === 'tools' && !selectedIntent ? 'pill-btn-primary' : 'pill-btn'}
            onClick={() => {
              setSelectedIntent(null);
              setActiveStudioView('tools');
            }}
          >
            All {TOOLS_MANIFEST.length}
          </button>
          <button
            type="button"
            className={activeStudioView === 'favorites' ? 'pill-btn-primary' : 'pill-btn'}
            onClick={() => setActiveStudioView('favorites')}
          >
            Saved ({favoriteIds.length})
          </button>
          <button
            type="button"
            className={activeStudioView === 'recent' ? 'pill-btn-primary' : 'pill-btn'}
            onClick={() => setActiveStudioView('recent')}
          >
            Recent
          </button>
          <button
            type="button"
            className={activeStudioView === 'folders' ? 'pill-btn-primary' : 'pill-btn'}
            onClick={() => setActiveStudioView('folders')}
          >
            Folders
          </button>
          {CATEGORIES_META.map((cat) => {
            const selected = activeStudioView === 'tools' && selectedIntent === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={selected ? 'pill-btn-primary' : 'pill-btn'}
                onClick={() => {
                  setSelectedIntent(cat.id);
                  setActiveStudioView('tools');
                }}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </div>

        {activeStudioView === 'tools' && (
          <div className="tool-subgroups-strip">
            <button
              type="button"
              className={activeSubGroup === 'all' ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 29, fontSize: '0.73rem', padding: '0 10px', flexShrink: 0 }}
              onClick={() => setActiveSubGroup('all')}
            >
              All Types
            </button>
            {TOOL_SUBGROUPS.map((sg) => (
              <button
                key={sg}
                type="button"
                className={activeSubGroup === sg ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 29, fontSize: '0.73rem', padding: '0 10px', flexShrink: 0 }}
                onClick={() => setActiveSubGroup(sg)}
              >
                {sg}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3-Column Clean Grid */}
      {displayedTools.length === 0 ? (
        <div
          style={{
            width: '100%',
            maxWidth: 980,
            padding: 36,
            borderRadius: 16,
            background: 'var(--bg-panel)',
            border: '1px dashed var(--border-strong)',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: '0.88rem',
          }}
        >
          {activeStudioView === 'favorites'
            ? 'No saved tools yet. Click the bookmark icon on any tool card to keep it handy.'
            : activeStudioView === 'recent'
              ? 'No recently opened tools yet.'
              : 'No matching tools found for this search.'}
        </div>
      ) : (
        <div className="tools-grid-3" style={{ maxWidth: 980 }}>
          {displayedTools.map((tool) => {
            const isFav = favoriteIds.includes(tool.id);
            const inFolder = activeFolder ? activeFolder.toolIds.includes(tool.id) : false;
            return (
              <div key={tool.id} className="tool-tile-card" role="article">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.71rem',
                      padding: '3px 9px',
                      borderRadius: 9,
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      fontWeight: 500,
                    }}
                  >
                    <CategoryGlyph category={tool.intentCategory} size={13} />
                    {tool.subGroup}
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    {activeFolder && (
                      <button
                        type="button"
                        className="icon-circle-btn"
                        style={{
                          width: 28,
                          height: 28,
                          color: inFolder ? 'var(--accent)' : 'var(--text-muted)',
                        }}
                        title={inFolder ? `In "${activeFolder.name}"` : `Add to "${activeFolder.name}"`}
                        aria-label={inFolder ? `Remove ${tool.name} from folder` : `Add ${tool.name} to folder`}
                        onClick={() => toggleToolInFolder(activeFolder.id, tool.id)}
                      >
                        <FolderDrawerIcon size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-circle-btn"
                      style={{ width: 28, height: 28 }}
                      aria-label={isFav ? `Remove ${tool.name} from saved` : `Save ${tool.name}`}
                      onClick={() => toggleFavorite(tool.id)}
                    >
                      <BookmarkStarIcon size={14} filled={isFav} />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => selectTool(tool.id, tool.defaultParams)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{tool.name}</div>
                  <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {tool.tagline}
                  </div>
                </button>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    paddingTop: 4,
                  }}
                >
                  <span className="mono" style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>
                    /tools/{tool.slug}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectTool(tool.id, tool.defaultParams)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: '0.76rem',
                      color: 'var(--accent)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Open <ArrowRightNavIcon size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredTools.length > visibleLimit && (
        <button
          type="button"
          className="pill-btn"
          onClick={() => setVisibleLimit((v) => v + 90)}
        >
          Show More ({filteredTools.length - visibleLimit} remaining)
        </button>
      )}
    </div>
  );
};

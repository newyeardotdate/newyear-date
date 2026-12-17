import React, { useState } from 'react';
import {
  ArrowLeftNavIcon,
  ArrowRightNavIcon,
  CategoryGlyph,
  FolderDrawerIcon,
  PlusAddIcon,
  TrashBinIcon,
} from '@/components/icons/AtelierIcons';
import { getToolById } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';

export const FolderManagerView: React.FC = () => {
  const folders = useWorkspaceStore((s) => s.folders);
  const activeFolderId = useWorkspaceStore((s) => s.activeFolderId);
  const setActiveFolderId = useWorkspaceStore((s) => s.setActiveFolderId);
  const createFolder = useWorkspaceStore((s) => s.createFolder);
  const deleteFolder = useWorkspaceStore((s) => s.deleteFolder);
  const toggleToolInFolder = useWorkspaceStore((s) => s.toggleToolInFolder);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const goHome = useWorkspaceStore((s) => s.goHome);

  const [newName, setNewName] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const activeFolder = folders.find((f) => f.id === activeFolderId) ?? folders[0] ?? null;

  const handleCreate = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createFolder(newName.trim());
    setNewName('');
    setShowCreate(false);
  };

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
        gap: 16,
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
            onClick={goHome}
          >
            <ArrowLeftNavIcon size={16} />
          </button>
          <div>
            <h1 className="font-editorial" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 500 }}>
              Workspace Folders
            </h1>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Organize your favorite tools into clean project folders stored privately in your browser.
            </div>
          </div>
        </div>

        <button
          type="button"
          className="pill-btn-primary"
          onClick={() => setShowCreate((v) => !v)}
        >
          <PlusAddIcon size={15} /> New Folder
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          style={{
            width: '100%',
            maxWidth: 980,
            padding: 12,
            borderRadius: 14,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder='Folder name (e.g. "Tax Docs", "YouTube Thumbnails")...'
            style={{
              flex: 1,
              minWidth: 220,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.84rem',
              outline: 'none',
            }}
          />
          <button type="submit" className="pill-btn-primary">
            Create Folder
          </button>
          <button type="button" className="pill-btn" onClick={() => setShowCreate(false)}>
            Cancel
          </button>
        </form>
      )}

      {/* Folder Tabs Strip */}
      <div
        style={{
          width: '100%',
          maxWidth: 980,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        {folders.map((folder) => {
          const isCurrent = activeFolder?.id === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              className={isCurrent ? 'pill-btn-primary' : 'pill-btn'}
              onClick={() => setActiveFolderId(folder.id)}
            >
              <FolderDrawerIcon size={15} />
              <span>{folder.name}</span>
              <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.8 }}>
                ({folder.toolIds.length})
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Folder Contents */}
      {activeFolder ? (
        <div
          style={{
            width: '100%',
            maxWidth: 980,
            padding: 18,
            borderRadius: 18,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '1rem' }}>{activeFolder.name}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {activeFolder.description}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="pill-btn"
                onClick={() => setActiveStudioView('tools')}
              >
                <PlusAddIcon size={14} /> Add Tools
              </button>
              {folders.length > 1 && (
                <button
                  type="button"
                  className="pill-btn"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => deleteFolder(activeFolder.id)}
                >
                  <TrashBinIcon size={14} /> Delete
                </button>
              )}
            </div>
          </div>

          {activeFolder.toolIds.length === 0 ? (
            <div
              style={{
                padding: 28,
                borderRadius: 14,
                border: '1px dashed var(--border-strong)',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: '0.84rem',
              }}
            >
              This folder is empty. Browse tools and click <strong>+ Folder</strong> on any tool card to pin it here.
            </div>
          ) : (
            <div className="tools-grid-3" style={{ maxWidth: '100%' }}>
              {activeFolder.toolIds.map((tid) => {
                const tool = getToolById(tid);
                if (!tool) return null;
                return (
                  <div key={tid} className="tool-tile-card" style={{ background: 'var(--bg-elevated)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <CategoryGlyph category={tool.intentCategory} size={14} />
                        {tool.subGroup}
                      </span>
                      <button
                        type="button"
                        className="icon-circle-btn"
                        style={{ width: 26, height: 26, color: 'var(--danger)' }}
                        aria-label={`Remove ${tool.name} from folder`}
                        onClick={() => toggleToolInFolder(activeFolder.id, tid)}
                      >
                        <TrashBinIcon size={13} />
                      </button>
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{tool.name}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{tool.tagline}</div>
                    </div>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ height: 30, fontSize: '0.75rem', justifyContent: 'space-between' }}
                      onClick={() => selectTool(tool.id, tool.defaultParams)}
                    >
                      <span>Open Tool</span>
                      <ArrowRightNavIcon size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightNavIcon,
  CategoryGlyph,
  CloseCrossIcon,
  SearchLensIcon,
} from '@/components/icons/AtelierIcons';
import {
  CATEGORIES_META,
  TOOLS_MANIFEST,
} from '@/registry/tools.manifest';
import { smartSearchForBeginners } from '@/registry/problem-matcher';
import { useWorkspaceStore } from '@/state/workspace.store';

export const CommandPalette: React.FC = () => {
  const open = useWorkspaceStore((s) => s.commandPaletteOpen);
  const setOpen = useWorkspaceStore((s) => s.setCommandPaletteOpen);
  const selectTool = useWorkspaceStore((s) => s.selectTool);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const results = useMemo(
    () => (query.trim() ? smartSearchForBeginners(query) : TOOLS_MANIFEST.slice(0, 10)),
    [query],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  if (!open) return null;

  const launchIndex = (idx: number) => {
    const tool = results[idx];
    if (!tool) return;
    selectTool(tool.id, tool.defaultParams);
    setOpen(false);
  };

  return (
    <div
      className="cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Find Any Tool"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="cmdk-dialog">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 14px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <SearchLensIcon size={17} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                launchIndex(activeIndex);
              }
            }}
            placeholder={`Search all ${TOOLS_MANIFEST.length} tools (e.g., "merge pdf", "heic", "qr code", "invoice")...`}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              color: 'var(--text-primary)',
              fontSize: '0.92rem',
              outline: 'none',
            }}
          />
          <button
            type="button"
            className="pill-btn"
            style={{ height: 26, padding: '0 8px', fontSize: '0.7rem' }}
            onClick={() => setOpen(false)}
          >
            <CloseCrossIcon size={12} /> ESC
          </button>
        </div>

        <div style={{ maxHeight: 380, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {results.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              No matching tool found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((tool, index) => {
              const selected = index === activeIndex;
              const cat = CATEGORIES_META.find((c) => c.id === tool.intentCategory);
              return (
                <button
                  key={tool.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => launchIndex(index)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 12,
                    border: '1px solid',
                    borderColor: selected ? 'var(--accent)' : 'transparent',
                    background: selected ? 'var(--accent-soft)' : 'transparent',
                    color: 'var(--text-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <CategoryGlyph category={tool.intentCategory} size={16} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{tool.name}</div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-secondary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {tool.tagline}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        padding: '2px 8px',
                        borderRadius: 8,
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {cat?.shortLabel ?? tool.intentCategory}
                    </span>
                    <ArrowRightNavIcon size={13} />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

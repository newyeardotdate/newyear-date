import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRightNavIcon,
  BookmarkStarIcon,
  CatalogGridIcon,
  CategoryGlyph,
  CheckSealIcon,
  CloseCrossIcon,
  FolderDrawerIcon,
  PasteClipboardIcon,
  PlusAddIcon,
  TuneSlidersIcon,
  UploadTrayIcon,
  VibeFlowIcon,
} from '@/components/icons/AtelierIcons';
import { encodeVibeShareHash, parseDashboardJson, planVibeWorkflow } from '@/ai/vibe-planner';
import { sniffFileMagicBytes, sniffRawText } from '@/engines/magic-bytes';
import { createSampleFileForKind } from '@/engines/sample-generator';
import { STARTER_PACKS } from '@/registry/problem-matcher';
import {
  CATEGORIES_META,
  TOOLS_MANIFEST,
  getToolById,
  getToolsForDetectedKind,
  type CategoryId,
} from '@/registry/tools.manifest';
import {
  useWorkspaceStore,
  type DashboardSectionId,
  type WorkspaceInputItem,
} from '@/state/workspace.store';
import { ToolErrorBoundary } from '@/components/workspace/ToolErrorBoundary';
import { ToolWorkbench } from '@/components/workspace/ToolWorkbench';

const BEGINNER_GOALS: {
  title: string;
  subtitle: string;
  category: CategoryId;
  toolId: string;
}[] = [
  {
    title: 'Edit or Shrink a PDF',
    subtitle: 'Combine files, reduce size for email, sign, or hide private text',
    category: 'pdf',
    toolId: 'pdf-compress',
  },
  {
    title: 'Convert & Fix Photos',
    subtitle: 'Turn iPhone photos into JPG, resize, crop, or remove GPS info',
    category: 'images',
    toolId: 'heic-to-jpg',
  },
  {
    title: 'Clean Spreadsheets',
    subtitle: 'Preview large CSV tables, remove duplicate rows, or export JSON',
    category: 'data',
    toolId: 'csv-studio',
  },
  {
    title: 'Format Text & Code',
    subtitle: 'Tidy up messy JSON, count words, convert cases, or check links',
    category: 'developer',
    toolId: 'json-formatter',
  },
  {
    title: 'Make QR or Invoices',
    subtitle: 'Create Wi-Fi QR codes, print-ready invoices, or receipts',
    category: 'business',
    toolId: 'qr-generator',
  },
  {
    title: 'Protect Private Files',
    subtitle: 'Lock files with a password or generate strong random passwords',
    category: 'security',
    toolId: 'encrypt-file',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const OmniDropZone: React.FC<{ initialToolId?: string }> = ({ initialToolId }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showTuneSettings, setShowTuneSettings] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [openPackId, setOpenPackId] = useState<string | null>(null);
  const [vibePrompt, setVibePrompt] = useState('');
  const [vibeBusy, setVibeBusy] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#pack=')) {
      setOpenPackId(window.location.hash.slice(6));
    }
  }, []);

  const items = useWorkspaceStore((s) => s.items);
  const sessionResults = useWorkspaceStore((s) => s.sessionResults);
  const folders = useWorkspaceStore((s) => s.folders);
  const activeFolderId = useWorkspaceStore((s) => s.activeFolderId);
  const selectedToolId = useWorkspaceStore((s) => s.selectedToolId);
  const toolParams = useWorkspaceStore((s) => s.toolParams);
  const favoriteIds = useWorkspaceStore((s) => s.favoriteIds);
  const dashboardPrefs = useWorkspaceStore((s) => s.dashboardPrefs);

  const addInputItems = useWorkspaceStore((s) => s.addInputItems);
  const removeItem = useWorkspaceStore((s) => s.removeItem);
  const clearWorkspace = useWorkspaceStore((s) => s.clearWorkspace);
  const setSelectedIntent = useWorkspaceStore((s) => s.setSelectedIntent);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const setActiveDrawer = useWorkspaceStore((s) => s.setActiveDrawer);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const updateToolParam = useWorkspaceStore((s) => s.updateToolParam);
  const toggleFavorite = useWorkspaceStore((s) => s.toggleFavorite);
  const toggleToolInFolder = useWorkspaceStore((s) => s.toggleToolInFolder);
  const addPipelineStep = useWorkspaceStore((s) => s.addPipelineStep);
  const setVibeDashboard = useWorkspaceStore((s) => s.setVibeDashboard);
  const moveDashboardSection = useWorkspaceStore((s) => s.moveDashboardSection);
  const toggleDashboardSection = useWorkspaceStore((s) => s.toggleDashboardSection);
  const resetDashboardLayout = useWorkspaceStore((s) => s.resetDashboardLayout);
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const reuseSessionResult = useWorkspaceStore((s) => s.reuseSessionResult);

  const launchVibePrompt = useCallback(
    async (rawPrompt: string) => {
      const q = rawPrompt.trim();
      if (!q || vibeBusy) return;
      setVibeBusy(true);
      try {
        const { getLoadedLlmTier, synthesizeVibeWithLocalLlm } = await import('@/ai/orchestrator/forgeai-client');
        const tier = getLoadedLlmTier();
        const plan = await planVibeWorkflow(q, {
          llmSynthesizer: tier ? async (p, cands) => await synthesizeVibeWithLocalLlm(p, cands) : undefined,
        });
        setVibeDashboard(plan, true);
        if (typeof window !== 'undefined') {
          window.location.hash = encodeVibeShareHash(plan);
        }
      } finally {
        setVibeBusy(false);
      }
    },
    [setVibeDashboard, vibeBusy],
  );

  const processFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      // Support dragging exported *.newyear-dashboard.json directly into Omni-Dropzone
      if (files.length === 1 && files[0].name.toLowerCase().endsWith('.json') && files[0].size < 512_000) {
        try {
          const text = await files[0].text();
          const imported = parseDashboardJson(text);
          if (imported) {
            setVibeDashboard(imported, true);
            pushToast('Dashboard Loaded', `${imported.title} (${imported.steps.length} steps)`);
            return;
          }
        } catch {
          // treat as ordinary JSON file input
        }
      }

      const parsed: WorkspaceInputItem[] = await Promise.all(
        files.map(async (file) => {
          const sniff = await sniffFileMagicBytes(file);
          return {
            id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            source: 'file',
            file,
            sniff,
            status: 'ready',
            progress: 0,
          };
        }),
      );
      addInputItems(parsed);
    },
    [addInputItems, pushToast, setVibeDashboard],
  );

  const processPastedText = useCallback(
    (raw: string) => {
      if (!raw.trim()) return;
      const sniff = sniffRawText(raw);
      addInputItems([
        {
          id: `paste-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `${sniff.label}`,
          source: 'paste',
          rawText: raw,
          sniff,
          status: 'ready',
          progress: 0,
        },
      ]);
      setShowPasteBox(false);
      setPasteText('');
    },
    [addInputItems],
  );

  const loadSample = async (kind: 'pdf' | 'image' | 'csv') => {
    const file = await createSampleFileForKind(kind);
    await processFiles([file]);
  };

  useEffect(() => {
    let dragCounter = 0;
    const onDragEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        dragCounter += 1;
        setIsDragging(true);
      }
    };
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const onDragLeave = () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setIsDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDragging(false);
      if (e.dataTransfer?.files?.length) void processFiles(e.dataTransfer.files);
    };
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTyping) return;
      if (e.clipboardData?.files?.length) {
        e.preventDefault();
        void processFiles(e.clipboardData.files);
        return;
      }
      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim().length > 0) {
        e.preventDefault();
        processPastedText(text);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [processFiles, processPastedText]);

  const primaryItem = items[0];
  const contextualTools = primaryItem ? getToolsForDetectedKind(primaryItem.sniff.kind) : [];
  const sawToolSelectionRef = useRef(false);
  if (selectedToolId) sawToolSelectionRef.current = true;
  const effectiveToolId = selectedToolId ?? (!sawToolSelectionRef.current ? initialToolId ?? null : null);
  const activeTool = effectiveToolId ? getToolById(effectiveToolId) : contextualTools[0];
  const isFavorite = activeTool ? favoriteIds.includes(activeTool.id) : false;
  const activeFolder = folders.find((f) => f.id === activeFolderId) ?? folders[0];
  const isInFolder = activeTool && activeFolder ? activeFolder.toolIds.includes(activeTool.id) : false;
  const activePack = STARTER_PACKS.find((p) => p.id === openPackId) ?? null;

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 860,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 20,
      }}
      data-dragging={isDragging ? 'true' : 'false'}
    >
      <input
        id="forge-file-input"
        ref={fileInputRef}
        type="file"
        multiple
        className="sr-only"
        aria-label="Choose local files"
        onChange={(e) => {
          if (e.target.files) void processFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {items.length === 0 && !activeTool ? (
        <>
          {/* Editorial Header + Layout Organizer Trigger */}
          <div style={{ textAlign: 'center', maxWidth: 680, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <h1
              style={{
                margin: 0,
                fontSize: 'clamp(1.65rem, 2.9vw, 2.2rem)',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.24,
              }}
            >
              Start every file fresh.{' '}
              <span className="cursive-accent">Locally in your browser.</span>
            </h1>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              100% Client-Side Utility Workspace · 0 Bytes Uploaded · {TOOLS_MANIFEST.length} free tools + NewYear AI.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
              <button
                type="button"
                className="pill-btn"
                aria-pressed={customizeOpen}
                style={{ height: 30, fontSize: '0.75rem' }}
                onClick={() => setCustomizeOpen((v) => !v)}
              >
                <TuneSlidersIcon size={13} />
                <span>Customize Dashboard</span>
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ height: 30, fontSize: '0.75rem' }}
                onClick={() => setActiveStudioView('vibe')}
              >
                <VibeFlowIcon size={13} />
                <span>Open Vibe Builder</span>
              </button>
            </div>
          </div>

          {customizeOpen && (
            <div className="dashboard-customizer-panel" role="region" aria-label="Customize dashboard layout">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Organize Your Dashboard</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Reorder or toggle blocks to match how you work. Preferences stay saved in your browser.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ height: 28, fontSize: '0.73rem' }}
                    onClick={resetDashboardLayout}
                  >
                    Reset Default
                  </button>
                  <button
                    type="button"
                    className="pill-btn-primary"
                    style={{ height: 28, padding: '0 12px', fontSize: '0.73rem' }}
                    onClick={() => setCustomizeOpen(false)}
                  >
                    Done
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {dashboardPrefs.sectionOrder.map((secId, idx) => {
                  const labels: Record<DashboardSectionId, string> = {
                    vibe_prompt: 'Vibe Workflow (Prompt-to-Dashboard)',
                    hero_features: 'Exclusive Hero Capabilities',
                    dropzone: 'File Dropzone & Quick Samples',
                    popular_moves: 'Popular Moves',
                    starter_packs: 'Starter Packs',
                  };
                  const isHidden = dashboardPrefs.hiddenSections.includes(secId);
                  return (
                    <div key={secId} className="dashboard-customizer-row">
                      <span style={{ fontSize: '0.81rem', fontWeight: 600, opacity: isHidden ? 0.55 : 1 }}>
                        {labels[secId]}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <button
                          type="button"
                          className="icon-circle-btn"
                          style={{ width: 26, height: 26, fontSize: '0.75rem' }}
                          disabled={idx === 0}
                          aria-label={`Move ${labels[secId]} up`}
                          onClick={() => moveDashboardSection(secId, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="icon-circle-btn"
                          style={{ width: 26, height: 26, fontSize: '0.75rem' }}
                          disabled={idx === dashboardPrefs.sectionOrder.length - 1}
                          aria-label={`Move ${labels[secId]} down`}
                          onClick={() => moveDashboardSection(secId, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="pill-btn"
                          style={{ height: 26, padding: '0 10px', fontSize: '0.72rem' }}
                          onClick={() => toggleDashboardSection(secId)}
                        >
                          {isHidden ? 'Show' : 'Hide'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dashboardPrefs.sectionOrder
            .filter((secId) => !dashboardPrefs.hiddenSections.includes(secId))
            .map((secId) => {
              if (secId === 'vibe_prompt') {
                return (
                  <div key={secId} className="vibe-prompt-bar-wrap">
                    <form
                      className="vibe-prompt-form"
                      data-tour="dropzone"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void launchVibePrompt(vibePrompt);
                      }}
                    >
                      <VibeFlowIcon size={15} />
                      <input
                        type="text"
                        className="vibe-prompt-input"
                        value={vibePrompt}
                        onChange={(e) => setVibePrompt(e.target.value)}
                        placeholder="Prompt-to-Dashboard: strip GPS, convert JPG, compress & zip"
                        aria-label="Prompt-to-Dashboard Vibe Workflow input"
                      />
                      <button
                        type="submit"
                        className="pill-btn-primary"
                        style={{ height: 32, padding: '0 13px', fontSize: '0.78rem' }}
                        disabled={vibeBusy}
                      >
                        {vibeBusy ? 'Building...' : 'Build Dashboard'}
                      </button>
                    </form>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ height: 25, fontSize: '0.71rem', padding: '0 10px' }}
                        onClick={() => void launchVibePrompt('Strip GPS from my iPhone photos, convert to JPG, compress under 500KB, and zip them')}
                      >
                        iPhone Photo Clean &amp; Zip
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ height: 25, fontSize: '0.71rem', padding: '0 10px' }}
                        onClick={() => void launchVibePrompt('Clean CSV rows and export JSON')}
                      >
                        Clean CSV → JSON
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ height: 25, fontSize: '0.71rem', padding: '0 10px' }}
                        onClick={() => void launchVibePrompt('Compress video and extract audio')}
                      >
                        Video Compress + Audio
                      </button>
                    </div>
                  </div>
                );
              }

              if (secId === 'hero_features') {
                return (
                  <div key={secId} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          Hero Capabilities
                        </span>
                        <span className="font-cursive" style={{ fontSize: '1.12rem' }}>
                          only on newyear.date
                        </span>
                      </div>
                      <span className="sunshine-pill">Zero Login · Zero API Credits</span>
                    </div>

                    <div className="hero-exclusive-grid">
                      <button
                        type="button"
                        className="hero-exclusive-card"
                        onClick={() => setActiveStudioView('vibe')}
                      >
                        <span className="sunshine-pill">Exclusive · Auto-Bridge</span>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Vibe Prompt-to-Dashboard</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.42 }}>
                          Type any multi-step goal to generate editable, type-checked tool dashboards with automatic format bridging.
                        </div>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--hint)', marginTop: 'auto' }}>
                          Open Vibe Builder →
                        </span>
                      </button>

                      <button
                        type="button"
                        className="hero-exclusive-card"
                        onClick={() => setActiveDrawer('ai')}
                      >
                        <span className="sunshine-pill">Zero API Tokens</span>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>NewYear AI &amp; WebGPU RAG</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.42 }}>
                          Query dropped PDFs/CSVs or find the right tool locally via MiniSearch vectors &amp; opt-in on-device LLMs.
                        </div>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--hint)', marginTop: 'auto' }}>
                          Ask NewYear AI →
                        </span>
                      </button>

                      <button
                        type="button"
                        className="hero-exclusive-card"
                        onClick={() => setActiveDrawer('rewards')}
                      >
                        <span className="sunshine-pill">0 B Outbound Monitor</span>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Verified Local Vault &amp; Workers</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.42 }}>
                          Files stay in browser RAM and IndexedDB (`newyear_date_vault_v1`). Track zero-upload proof live.
                        </div>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--hint)', marginTop: 'auto' }}>
                          Inspect Privacy Vault →
                        </span>
                      </button>

                      <button
                        type="button"
                        className="hero-exclusive-card"
                        onClick={() => void launchVibePrompt('Convert HEIC photo to JPG then merge PDF')}
                      >
                        <span className="sunshine-pill">Stateless #r= + .json</span>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Shareable &amp; Portable Pipelines</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.42 }}>
                          Share any custom workflow as a zero-login `#r=` link or drop `.newyear-dashboard.json` to reload anytime.
                        </div>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--hint)', marginTop: 'auto' }}>
                          Try Auto-Bridged Flow →
                        </span>
                      </button>
                    </div>
                  </div>
                );
              }

              if (secId === 'dropzone') {
                return (
                  <div key={secId} className={`friendly-dropzone ${isDragging ? 'is-dragging' : ''}`}>
                    <div className="dropzone-tray-badge" aria-hidden="true">
                      <UploadTrayIcon size={20} />
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="pill-btn-primary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <UploadTrayIcon size={16} />
                        Choose File from Computer
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => setShowPasteBox((v) => !v)}
                      >
                        <PasteClipboardIcon size={15} />
                        Paste Text or Link
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => {
                          setSelectedIntent(null);
                          setActiveStudioView('tools');
                        }}
                      >
                        <CatalogGridIcon size={15} />
                        Browse All {TOOLS_MANIFEST.length} Tools
                      </button>
                    </div>

                    <div className="format-chip-row" aria-label="Supported file types">
                      <span className="format-chip">PDF</span>
                      <span className="format-chip">JPG · PNG · HEIC · WebP</span>
                      <span className="format-chip">CSV · JSON · YAML</span>
                      <span className="format-chip">ZIP · .newyear-dashboard.json</span>
                      <span className="format-chip">Text · Code · Links</span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', alignItems: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      <span>No file handy? Try a sample:</span>
                      <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.72rem', padding: '0 9px' }} onClick={() => void loadSample('pdf')}>
                        Sample PDF
                      </button>
                      <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.72rem', padding: '0 9px' }} onClick={() => void loadSample('image')}>
                        Sample Photo
                      </button>
                      <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.72rem', padding: '0 9px' }} onClick={() => void loadSample('csv')}>
                        Sample Spreadsheet
                      </button>
                    </div>

                    {showPasteBox && (
                      <div
                        style={{
                          width: '100%',
                          maxWidth: 560,
                          padding: 10,
                          borderRadius: 12,
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-strong)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <textarea
                          rows={4}
                          value={pasteText}
                          onChange={(e) => setPasteText(e.target.value)}
                          placeholder="Paste any text, JSON, web link, or spreadsheet rows..."
                          style={{
                            width: '100%',
                            borderRadius: 8,
                            padding: 10,
                            background: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: '0.8rem',
                            outline: 'none',
                          }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                          <button type="button" className="pill-btn" onClick={() => setShowPasteBox(false)}>
                            Cancel
                          </button>
                          <button type="button" className="pill-btn-primary" onClick={() => processPastedText(pasteText)}>
                            Continue
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              if (secId === 'popular_moves') {
                return (
                  <div key={secId} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        Popular Moves
                      </span>
                      <span className="font-cursive" style={{ fontSize: '1.12rem' }}>
                        one tap &amp; done
                      </span>
                    </div>
                    <div className="goal-grid" role="group" aria-label="Popular tasks">
                      {BEGINNER_GOALS.map((goal) => (
                        <button
                          key={goal.toolId}
                          type="button"
                          className="goal-card"
                          onClick={() => selectTool(goal.toolId)}
                        >
                          <div className="suggestion-icon">
                            <CategoryGlyph category={goal.category} size={18} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{goal.title}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.38, marginTop: 2 }}>
                              {goal.subtitle}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              return (
                <div key={secId} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Starter Packs
                    </span>
                    <span className="font-cursive" style={{ fontSize: '1.12rem' }}>
                      zero setup needed
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {STARTER_PACKS.map((pack) => {
                      const selected = openPackId === pack.id;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          className={selected ? 'pill-btn-primary' : 'pill-btn'}
                          style={{ height: 34, fontSize: '0.78rem' }}
                          onClick={() => setOpenPackId(selected ? null : pack.id)}
                        >
                          <CategoryGlyph category={pack.category} size={14} />
                          <span>{pack.title}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activePack && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--text-primary)' }}>{activePack.title}:</strong> {activePack.subtitle}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {activePack.toolIds.map((tid) => {
                          const t = getToolById(tid);
                          if (!t) return null;
                          return (
                            <button
                              key={tid}
                              type="button"
                              className="pill-btn"
                              style={{ background: 'var(--bg-surface)' }}
                              onClick={() => selectTool(t.id, t.defaultParams)}
                            >
                              {t.shortActionLabel} <ArrowRightNavIcon size={12} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </>
      ) : (
        <div className="inspector-card" role="region" aria-label="Active Tool Workspace">
          {/* Guided 3-Step Indicator for Beginners */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              paddingBottom: 10,
              borderBottom: '1px solid var(--border-subtle)',
              fontSize: '0.76rem',
              color: 'var(--text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, color: items.length > 0 ? 'var(--success)' : 'var(--accent)' }}>
                1. Choose File
              </span>
              <span>→</span>
              <span style={{ fontWeight: 600, color: activeTool ? 'var(--accent)' : 'var(--text-muted)' }}>
                2. Pick Options &amp; Run
              </span>
              <span>→</span>
              <span>3. Save Result</span>
            </div>

            {primaryItem && (
              <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Detected: <strong style={{ color: 'var(--text-primary)' }}>{primaryItem.sniff.label}</strong>
              </span>
            )}
          </div>

          {/* Action Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {activeTool && (
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 30, fontSize: '0.75rem' }}
                  onClick={() => {
                    setSelectedIntent(activeTool.intentCategory);
                    setActiveStudioView('tools');
                  }}
                >
                  <CategoryGlyph category={activeTool.intentCategory} size={13} />
                  <span>
                    All {CATEGORIES_META.find((c) => c.id === activeTool.intentCategory)?.shortLabel} Tools
                  </span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {activeTool && activeFolder && (
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 30, fontSize: '0.74rem' }}
                  onClick={() => toggleToolInFolder(activeFolder.id, activeTool.id)}
                >
                  <FolderDrawerIcon size={13} />
                  {isInFolder ? `In "${activeFolder.name}"` : `+ ${activeFolder.name}`}
                </button>
              )}
              {activeTool && (
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 30, fontSize: '0.74rem' }}
                  onClick={() => toggleFavorite(activeTool.id)}
                >
                  <BookmarkStarIcon size={14} filled={isFavorite} />
                  {isFavorite ? 'Saved' : 'Save'}
                </button>
              )}
              <button
                type="button"
                className="pill-btn"
                style={{ height: 30, fontSize: '0.74rem' }}
                onClick={() => fileInputRef.current?.click()}
              >
                <PlusAddIcon size={13} /> {items.length > 0 ? 'Add File' : 'Choose File'}
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ height: 30, fontSize: '0.74rem' }}
                onClick={clearWorkspace}
              >
                <CloseCrossIcon size={13} /> Start Over
              </button>
            </div>
          </div>

          {/* Loaded File Chips */}
          {items.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '5px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.78rem',
                  }}
                >
                  <CheckSealIcon size={13} />
                  <span style={{ fontWeight: 500 }}>{item.name}</span>
                  <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.71rem' }}>
                    {formatBytes(item.sniff.byteLength)}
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
                      padding: 1,
                      display: 'inline-flex',
                    }}
                  >
                    <CloseCrossIcon size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Contextual Suggestions for Dropped Files */}
          {contextualTools.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                What you can do with this file:
              </span>
              {contextualTools.map((tool) => {
                const isSelected = activeTool?.id === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className={isSelected ? 'pill-btn-primary' : 'pill-btn'}
                    style={{ height: 30, fontSize: '0.76rem' }}
                    onClick={() => selectTool(tool.id, tool.defaultParams)}
                  >
                    {tool.shortActionLabel}
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Tool Panel */}
          {activeTool && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>{activeTool.name}</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                    {activeTool.tagline}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {activeTool.paramSchema.length > 0 && (
                    <button
                      type="button"
                      className="pill-btn"
                      aria-expanded={showTuneSettings}
                      onClick={() => setShowTuneSettings((v) => !v)}
                    >
                      <TuneSlidersIcon size={14} />
                      Options
                    </button>
                  )}
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => addPipelineStep(activeTool.id, toolParams)}
                  >
                    + Add to Multi-Step
                  </button>
                </div>
              </div>

              {showTuneSettings && activeTool.paramSchema.length > 0 && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: 10,
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  {activeTool.paramSchema.map((param) => (
                    <label
                      key={param.key}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        fontSize: '0.76rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span>{param.label}</span>
                      {param.type === 'select' ? (
                        <select
                          value={String(toolParams[param.key] ?? param.defaultValue)}
                          onChange={(e) => updateToolParam(param.key, e.target.value)}
                          style={{
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-strong)',
                          }}
                        >
                          {param.options?.map((opt) => (
                            <option key={String(opt.value)} value={String(opt.value)}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : param.type === 'boolean' ? (
                        <input
                          type="checkbox"
                          checked={Boolean(toolParams[param.key] ?? param.defaultValue)}
                          onChange={(e) => updateToolParam(param.key, e.target.checked)}
                          style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
                        />
                      ) : (
                        <input
                          type={param.type === 'number' ? 'number' : 'text'}
                          min={param.min}
                          max={param.max}
                          value={String(toolParams[param.key] ?? param.defaultValue)}
                          onChange={(e) =>
                            updateToolParam(
                              param.key,
                              param.type === 'number' ? Number(e.target.value) : e.target.value,
                            )
                          }
                          style={{
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-strong)',
                          }}
                        />
                      )}
                    </label>
                  ))}
                </div>
              )}

              <ToolErrorBoundary>
                <ToolWorkbench
                  tool={activeTool}
                  initialText={primaryItem?.rawText}
                  loadedFiles={items.map((i) => i.file).filter((f): f is File => Boolean(f))}
                />
              </ToolErrorBoundary>

              {activeTool.chainWith.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Next step ideas:</span>
                  {activeTool.chainWith.map((nextId) => {
                    const nextTool = getToolById(nextId);
                    if (!nextTool) return null;
                    return (
                      <button
                        key={nextId}
                        type="button"
                        className="pill-btn"
                        style={{ height: 28, padding: '0 10px', fontSize: '0.74rem' }}
                        onClick={() => addPipelineStep(nextTool.id, nextTool.defaultParams)}
                      >
                        + {nextTool.shortActionLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Session Recent Results Tray */}
      {sessionResults.length > 0 && (
        <div
          style={{
            width: '100%',
            padding: 12,
            borderRadius: 12,
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Recent Finished Files (This Session)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {sessionResults.map((res) => (
              <div
                key={res.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                }}
              >
                <span style={{ fontWeight: 600 }}>{res.name}</span>
                <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                  {formatBytes(res.size)}
                </span>
                <a
                  href={res.blobUrl}
                  download={res.name}
                  style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}
                >
                  Save
                </a>
                <button
                  type="button"
                  onClick={() => void reuseSessionResult(res.id)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: '0.73rem',
                    padding: 0,
                  }}
                >
                  Reuse
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

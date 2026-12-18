import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftNavIcon,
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
import { VisualTemplatesShowcase } from '@/components/workspace/VisualTemplatesShowcase';

const STUDIO_LAUNCHERS: {
  id: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  toolId: string;
  badge: string;
}[] = [
  {
    id: 'pdf',
    title: 'PDF Visual Studio',
    subtitle: 'Sign, edit, merge, split, annotate & redact PDFs',
    category: 'pdf',
    toolId: 'pdf-sign',
    badge: '69 tools',
  },
  {
    id: 'images',
    title: 'Photo & Canvas',
    subtitle: 'PhotoQuill filters, crop, text, frames & ICO',
    category: 'images',
    toolId: 'photo-editor',
    badge: '112 tools',
  },
  {
    id: 'media',
    title: 'Media Timeline',
    subtitle: 'Waveform trim, synth WAV, TTS & recorder',
    category: 'media',
    toolId: 'audio-trimmer',
    badge: '49 tools',
  },
  {
    id: 'business',
    title: 'Docs & Invoices',
    subtitle: 'Write docs, ATS check, diff & invoice PDFs',
    category: 'business',
    toolId: 'invoice-generator',
    badge: '41 tools',
  },
  {
    id: 'data',
    title: 'Sheets & Charts',
    subtitle: 'Clean CSV tables, plot charts & bundle ZIPs',
    category: 'data',
    toolId: 'csv-chart',
    badge: '48 tools',
  },
  {
    id: 'developer',
    title: 'Calc & Dev Studio',
    subtitle: 'Loan EMI, CSS glass, contrast, QR & JSON',
    category: 'developer',
    toolId: 'json-formatter',
    badge: '166 tools',
  },
];

const CANVA_HOME_TABS: { id: 'all' | CategoryId; label: string }[] = [
  { id: 'all', label: 'All Studios' },
  { id: 'pdf', label: 'PDF' },
  { id: 'images', label: 'Photo & Canvas' },
  { id: 'media', label: 'Video & Audio' },
  { id: 'business', label: 'Docs & Invoices' },
  { id: 'data', label: 'Data & CSV' },
  { id: 'developer', label: 'Dev & Calc' },
];

const BEGINNER_GOALS: {
  title: string;
  subtitle: string;
  category: CategoryId;
  toolId: string;
}[] = [
  {
    title: 'Sign or Compress PDF',
    subtitle: 'Place handwritten signatures or shrink PDFs under size limits',
    category: 'pdf',
    toolId: 'pdf-compress',
  },
  {
    title: 'Convert & Enhance Photos',
    subtitle: 'HEIC to JPG, Duotone, resize, crop, or strip GPS EXIF tags',
    category: 'images',
    toolId: 'heic-to-jpg',
  },
  {
    title: 'Chart & Clean CSV',
    subtitle: 'Filter large CSV sheets, plot bar stats, or export clean JSON',
    category: 'data',
    toolId: 'csv-studio',
  },
  {
    title: 'Write Docs & Invoices',
    subtitle: 'Draft invoices, score resumes, diff revisions, or save PDFs',
    category: 'business',
    toolId: 'invoice-generator',
  },
  {
    title: 'Generate Audio & WAV',
    subtitle: 'Trim recordings, export pure frequency tones, or synthesize voice',
    category: 'media',
    toolId: 'tone-generator',
  },
  {
    title: 'Loan EMI & Dev Tools',
    subtitle: 'Compute loans, test RegEx, format JSON, or lock private files',
    category: 'developer',
    toolId: 'loan-calculator',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const OmniDropZone: React.FC<{ initialToolId?: string }> = ({ initialToolId }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [showTuneSettings, setShowTuneSettings] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [openPackId, setOpenPackId] = useState<string | null>(null);
  const [vibePrompt, setVibePrompt] = useState('');
  const [vibeBusy, setVibeBusy] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [homeTab, setHomeTab] = useState<'all' | CategoryId>('all');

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
  const didLeaveInitialTool = useWorkspaceStore((s) => s.didLeaveInitialTool);
  const toolParams = useWorkspaceStore((s) => s.toolParams);
  const favoriteIds = useWorkspaceStore((s) => s.favoriteIds);
  const recentToolIds = useWorkspaceStore((s) => s.recentToolIds);
  const dashboardPrefs = useWorkspaceStore((s) => s.dashboardPrefs);

  const addInputItems = useWorkspaceStore((s) => s.addInputItems);
  const removeItem = useWorkspaceStore((s) => s.removeItem);
  const clearWorkspace = useWorkspaceStore((s) => s.clearWorkspace);
  const goHome = useWorkspaceStore((s) => s.goHome);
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
  const effectiveToolId = selectedToolId ?? (!didLeaveInitialTool && !sawToolSelectionRef.current ? initialToolId ?? null : null);
  const activeTool = effectiveToolId ? getToolById(effectiveToolId) : contextualTools[0];
  const isFavorite = activeTool ? favoriteIds.includes(activeTool.id) : false;
  const activeFolder = folders.find((f) => f.id === activeFolderId) ?? folders[0];
  const isInFolder = activeTool && activeFolder ? activeFolder.toolIds.includes(activeTool.id) : false;
  const activePack = STARTER_PACKS.find((p) => p.id === openPackId) ?? null;
  const triggerFilePicker = () => document.getElementById('forge-file-input')?.click();

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 960,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 18,
      }}
      data-dragging={isDragging ? 'true' : 'false'}
    >

      {items.length === 0 && !activeTool ? (
        <>
          {/* Canva-Organized Hero Greeting + Studio Category Pills */}
          <div style={{ textAlign: 'center', maxWidth: 920, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <h1
              style={{
                margin: 0,
                fontSize: 'clamp(1.6rem, 2.7vw, 2.1rem)',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.2,
              }}
            >
              What will you create today?{' '}
              <span className="cursive-accent" style={{ display: 'inline-block' }}>Locally in your browser.</span>
            </h1>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              Free client-side studio · 0 Bytes Uploaded · {TOOLS_MANIFEST.length} tools ready with zero sign-in.
            </p>

            {/* Canva-style horizontal Studio Tab Strip */}
            <div className="canva-studio-tabs" role="tablist" aria-label="Studio focus tabs">
              {CANVA_HOME_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={homeTab === t.id}
                  className={homeTab === t.id ? 'pill-btn-primary' : 'pill-btn'}
                  style={{ height: 31, fontSize: '0.75rem', padding: '0 12px' }}
                  onClick={() => setHomeTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                className="pill-btn"
                aria-pressed={customizeOpen}
                style={{ height: 31, fontSize: '0.73rem', padding: '0 10px' }}
                onClick={() => setCustomizeOpen((v) => !v)}
                title="Customize Studio sections"
              >
                <TuneSlidersIcon size={13} />
                <span>Layout</span>
              </button>
            </div>
          </div>

          {customizeOpen && (
            <div className="dashboard-customizer-panel" role="region" aria-label="Customize dashboard layout">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Organize Your Dashboard</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Reorder or hide Studio Home blocks. Preferences stay saved in your browser.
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
                    vibe_prompt: 'Vibe Prompt & Dropzone',
                    hero_features: 'OpenStudio Capabilities',
                    dropzone: 'File Dropzone & Quick Samples',
                    popular_moves: 'Quick Tasks & Studios',
                    starter_packs: 'Starter Packs & Pipelines',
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

          {(recentToolIds.length > 0 || sessionResults.length > 0) && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Jump Back In
                </span>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 26, fontSize: '0.71rem', padding: '0 10px' }}
                  onClick={() => setActiveStudioView('recent')}
                >
                  All Recent ({recentToolIds.length}) →
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {recentToolIds.slice(0, 5).map((tid) => {
                  const t = getToolById(tid);
                  if (!t) return null;
                  return (
                    <button
                      key={`jump-${tid}`}
                      type="button"
                      className="pill-btn"
                      style={{ height: 32, fontSize: '0.75rem', padding: '0 11px', flexShrink: 0 }}
                      onClick={() => selectTool(t.id)}
                    >
                      <CategoryGlyph category={t.intentCategory} size={13} />
                      <span>{t.name}</span>
                    </button>
                  );
                })}
                {sessionResults.slice(0, 3).map((sr) => (
                  <button
                    key={`jump-res-${sr.id}`}
                    type="button"
                    className="pill-btn"
                    style={{
                      height: 32,
                      fontSize: '0.74rem',
                      padding: '0 11px',
                      flexShrink: 0,
                      borderColor: 'var(--success-border)',
                      color: 'var(--success)',
                    }}
                    onClick={() => {
                      void reuseSessionResult(sr.id);
                      selectTool(sr.toolId);
                    }}
                    title="Re-open saved output in studio"
                  >
                    <span>Re-open {sr.name.slice(0, 22)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Primary Canva Launch-a-Studio Grid (Always Above the Fold) */}
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Open a Creative Studio
                </span>
                <span className="font-cursive" style={{ fontSize: '1.08rem' }}>
                  instant browser canvas
                </span>
              </div>
              <button
                type="button"
                className="pill-btn"
                style={{ height: 28, fontSize: '0.73rem', padding: '0 10px' }}
                onClick={() => {
                  setSelectedIntent(homeTab === 'all' ? null : homeTab);
                  setActiveStudioView('tools');
                }}
              >
                <CatalogGridIcon size={13} />
                <span>Explore all {TOOLS_MANIFEST.length} tools →</span>
              </button>
            </div>

            <div className="studio-launcher-grid">
              {STUDIO_LAUNCHERS.filter((s) => homeTab === 'all' || s.category === homeTab).map((studio) => (
                <button
                  key={studio.id}
                  type="button"
                  className="studio-launcher-card"
                  onClick={() => selectTool(studio.toolId)}
                >
                  <div className="studio-launcher-badge">
                    <CategoryGlyph category={studio.category} size={20} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>{studio.title}</span>
                      <span className="mono" style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                        {studio.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.35, marginTop: 2 }}>
                      {studio.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <VisualTemplatesShowcase />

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
                        placeholder="Describe a workflow: strip GPS from photos, compress PDF, clean CSV..."
                        aria-label="Prompt-to-Dashboard Vibe Workflow input"
                      />
                      <button
                        type="submit"
                        className="pill-btn-primary"
                        style={{ height: 32, padding: '0 13px', fontSize: '0.78rem' }}
                        disabled={vibeBusy}
                      >
                        {vibeBusy ? 'Building...' : 'Build Workflow'}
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

              if (secId === 'dropzone') {
                return (
                  <div key={secId} className={`friendly-dropzone ${isDragging ? 'is-dragging' : ''}`} style={{ padding: '18px 18px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="pill-btn-primary"
                        onClick={triggerFilePicker}
                      >
                        <UploadTrayIcon size={16} />
                        Drop or Choose File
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
                        onClick={() => setActiveStudioView('vibe')}
                      >
                        <VibeFlowIcon size={15} />
                        Open Vibe Builder
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <span>Supports PDF, JPG, PNG, HEIC, CSV, JSON, Audio, Video &amp; ZIP · Try a sample:</span>
                      <button type="button" className="pill-btn" style={{ height: 25, fontSize: '0.71rem', padding: '0 9px' }} onClick={() => void loadSample('pdf')}>
                        Sample PDF
                      </button>
                      <button type="button" className="pill-btn" style={{ height: 25, fontSize: '0.71rem', padding: '0 9px' }} onClick={() => void loadSample('image')}>
                        Sample Photo
                      </button>
                      <button type="button" className="pill-btn" style={{ height: 25, fontSize: '0.71rem', padding: '0 9px' }} onClick={() => void loadSample('csv')}>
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
                        Quick Tasks
                      </span>
                      <span className="font-cursive" style={{ fontSize: '1.1rem' }}>
                        one tap &amp; done
                      </span>
                    </div>
                    <div className="goal-grid" role="group" aria-label="Popular tasks">
                      {BEGINNER_GOALS.filter((g) => homeTab === 'all' || g.category === homeTab).map((goal) => (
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
                            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{goal.title}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.38, marginTop: 2 }}>
                              {goal.subtitle}
                            </div>
                          </div>
                        </button>
                      ))}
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
                          Built-In Capabilities
                        </span>
                        <span className="font-cursive" style={{ fontSize: '1.1rem' }}>
                          zero login, zero upload
                        </span>
                      </div>
                      <span className="sunshine-pill">Runs 100% On Your Device</span>
                    </div>

                    <div className="hero-exclusive-grid">
                      <button
                        type="button"
                        className="hero-exclusive-card"
                        onClick={() => setActiveStudioView('vibe')}
                      >
                        <span className="sunshine-pill">Auto-Bridged Steps</span>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Prompt-to-Dashboard</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          Describe any multi-step task to build a clean pipeline that chains file formats automatically.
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
                        <span className="sunshine-pill">Zero API Credits</span>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>NewYear AI &amp; GPU Rack</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          Search all {TOOLS_MANIFEST.length} tools or ask questions about dropped documents offline using WebGPU.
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
                        <span className="sunshine-pill">Live Privacy Proof</span>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>On-Device Storage Vault</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          Every document stays in local browser memory with a live network monitor verifying 0 bytes uploaded.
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
                        <span className="sunshine-pill">One-Click Share</span>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Portable Workflow Links</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          Save or share reusable multi-step recipes by link or portable workspace file without creating an account.
                        </div>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--hint)', marginTop: 'auto' }}>
                          Try Sample Workflow →
                        </span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div key={secId} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Ready-Made Recipes
                    </span>
                    <span className="font-cursive" style={{ fontSize: '1.1rem' }}>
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
              <button
                type="button"
                className="pill-btn"
                style={{ height: 30, fontSize: '0.75rem' }}
                onClick={goHome}
              >
                <ArrowLeftNavIcon size={13} />
                <span>Home</span>
              </button>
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
                onClick={triggerFilePicker}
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

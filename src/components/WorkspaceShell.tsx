import React, { Suspense, lazy, useEffect, useState } from 'react';
import { decodeVibeShareHash, parseDashboardJson } from '@/ai/vibe-planner';
import { sniffFileMagicBytes } from '@/engines/magic-bytes';
import { TOOLS_MANIFEST, type CategoryId } from '@/registry/tools.manifest';
import { resolveHostConfig } from '@/config/hosts';
import { useWorkspaceStore } from '@/state/workspace.store';
import { getOrInitProfile } from '@/state/progression.db';
import { applySystemBrainToDocument, probeHardwareCapabilities } from '@/utils/hardware-probe';
import { startNetworkIsolationAudit } from '@/utils/network-audit';
import {
  CatalogGridIcon,
  GuideCompassIcon,
  PipelineBridgeIcon,
  StudioHomeIcon,
  VibeFlowIcon,
} from '@/components/icons/AtelierIcons';
import { TopAtelierBar } from '@/components/layout/TopAtelierBar';
import { NavigationRail } from '@/components/layout/NavigationRail';
import { ToastStack } from '@/components/layout/ToastStack';
import { OmniDropZone } from '@/components/workspace/OmniDropZone';
import {
  STUDIO_TOUR_STORAGE_KEY,
  StudioGuideTutorial,
} from '@/components/workspace/StudioGuideTutorial';

const StudioRightPanel = lazy(() =>
  import('@/components/layout/StudioRightPanel').then((m) => ({ default: m.StudioRightPanel })),
);

const VibeDashboard = lazy(() =>
  import('@/components/VibeDashboard').then((m) => ({ default: m.VibeDashboard })),
);

const ToolsCatalogView = lazy(() =>
  import('@/components/workspace/ToolsCatalogView').then((m) => ({ default: m.ToolsCatalogView })),
);
const FolderManagerView = lazy(() =>
  import('@/components/workspace/FolderManagerView').then((m) => ({ default: m.FolderManagerView })),
);
const CommandPalette = lazy(() =>
  import('@/components/workspace/CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

interface WorkspaceShellProps {
  initialToolId?: string;
  initialCategory?: CategoryId;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  initialToolId,
  initialCategory,
}) => {
  const activeDrawer = useWorkspaceStore((s) => s.activeDrawer);
  const activeStudioView = useWorkspaceStore((s) => s.activeStudioView);
  const pipelineSteps = useWorkspaceStore((s) => s.pipelineSteps);
  const announcement = useWorkspaceStore((s) => s.announcement);

  const hydrateLocalPrefs = useWorkspaceStore((s) => s.hydrateLocalPrefs);
  const setSelectedIntent = useWorkspaceStore((s) => s.setSelectedIntent);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const setActiveDrawer = useWorkspaceStore((s) => s.setActiveDrawer);
  const setHardware = useWorkspaceStore((s) => s.setHardware);
  const setProfileRecord = useWorkspaceStore((s) => s.setProfileRecord);
  const recordOutboundTraffic = useWorkspaceStore((s) => s.recordOutboundTraffic);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const goHome = useWorkspaceStore((s) => s.goHome);
  const addInputItems = useWorkspaceStore((s) => s.addInputItems);
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const addPipelineStep = useWorkspaceStore((s) => s.addPipelineStep);
  const setVibeDashboard = useWorkspaceStore((s) => s.setVibeDashboard);
  const hydrateSavedDashboards = useWorkspaceStore((s) => s.hydrateSavedDashboards);
  const setTourOpen = useWorkspaceStore((s) => s.setTourOpen);

  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    hydrateLocalPrefs();
    void hydrateSavedDashboards();

    const applyHashRoute = () => {
      if (typeof window === 'undefined') return;
      const h = window.location.hash;
      if (h.startsWith('#cfg=') || h.startsWith('#r=')) {
        const decodedVibe = decodeVibeShareHash(h);
        if (decodedVibe) {
          setVibeDashboard(decodedVibe, true);
          for (const step of decodedVibe.steps) {
            addPipelineStep(step.toolId, step.params);
          }
        }
      } else if (h === '#view=vibe') {
        setActiveStudioView('vibe');
      } else if (h === '#view=tools') {
        setSelectedIntent(null);
        setActiveStudioView('tools');
      } else if (h === '#view=folders') {
        setActiveStudioView('folders');
      } else if (h === '#tab=ai') {
        setActiveDrawer('ai');
      } else {
        const hostCfg = resolveHostConfig(window.location.hostname);
        if (hostCfg.defaultView === 'tools') {
          setSelectedIntent(null);
          setActiveStudioView('tools');
        } else if (hostCfg.defaultView === 'ai') {
          setActiveDrawer('ai');
        } else if (hostCfg.defaultView === 'recipes' && hostCfg.initialCategory) {
          setSelectedIntent(hostCfg.initialCategory);
          setActiveStudioView('tools');
        } else {
          setActiveDrawer('none');
        }
      }
    };

    applyHashRoute();
    window.addEventListener('hashchange', applyHashRoute);

    if (initialToolId) {
      selectTool(initialToolId);
    } else if (initialCategory) {
      setSelectedIntent(initialCategory);
      setActiveStudioView('tools');
    }

    let tourTimer: ReturnType<typeof setTimeout> | null = null;
    if (!initialToolId && !initialCategory && !window.location.hash) {
      try {
        if (localStorage.getItem(STUDIO_TOUR_STORAGE_KEY) !== 'done') {
          tourTimer = setTimeout(() => setTourOpen(true), 420);
        }
      } catch {
        // ignore storage errors
      }
    }

    return () => {
      window.removeEventListener('hashchange', applyHashRoute);
      if (tourTimer) clearTimeout(tourTimer);
    };
  }, [initialToolId, initialCategory, hydrateLocalPrefs, hydrateSavedDashboards, selectTool, setSelectedIntent, setActiveStudioView, setActiveDrawer, addPipelineStep, setVibeDashboard, setTourOpen]);

  useEffect(() => {
    applySystemBrainToDocument();
    void probeHardwareCapabilities().then(setHardware);
    void getOrInitProfile().then(setProfileRecord);

    const onViewportAdapt = () => {
      applySystemBrainToDocument();
      void probeHardwareCapabilities().then(setHardware);
    };
    window.addEventListener('resize', onViewportAdapt, { passive: true });
    window.addEventListener('orientationchange', onViewportAdapt, { passive: true });

    const stopNetAudit = startNetworkIsolationAudit((entry) => {
      recordOutboundTraffic(entry.bytes, entry);
    });

    return () => {
      window.removeEventListener('resize', onViewportAdapt);
      window.removeEventListener('orientationchange', onViewportAdapt);
      stopNetAudit();
    };
  }, [recordOutboundTraffic, setHardware, setProfileRecord]);

  const handleGlobalFilePick = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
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
        // treat as normal JSON file input
      }
    }
    const parsed = await Promise.all(
      files.map(async (file) => ({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        source: 'file' as const,
        file,
        sniff: await sniffFileMagicBytes(file),
        status: 'ready' as const,
        progress: 0,
      })),
    );
    addInputItems(parsed);
  };

  return (
    <div className="studio-shell" data-hydrated={hydrated ? 'true' : 'false'}>
      <input
        id="forge-file-input"
        type="file"
        multiple
        className="sr-only"
        aria-label="Choose local files"
        onChange={(e) => {
          void handleGlobalFilePick(e.target.files);
          e.target.value = '';
        }}
      />
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <TopAtelierBar />

      <div className="studio-body">
        <NavigationRail />

        <main className={`studio-canvas ${activeDrawer !== 'none' ? 'has-right-panel' : ''}`}>
          <div className="studio-canvas-scroll">
          {activeStudioView === 'studio' ? (
            <OmniDropZone initialToolId={initialToolId} />
          ) : activeStudioView === 'vibe' ? (
            <Suspense fallback={null}>
              <VibeDashboard />
            </Suspense>
          ) : (
            <Suspense fallback={null}>
              {activeStudioView === 'folders' ? <FolderManagerView /> : <ToolsCatalogView />}
            </Suspense>
          )}

          <div className="canvas-pocket-slot">
            <footer className="canvas-disclaimer canvas-pocket">
              <span>
                <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>newyear.date</strong>
                {' · '}
                {TOOLS_MANIFEST.length} free local tools
                {' · '}
                0 Bytes Uploaded
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <a href="/features" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>Features</a>
                <span aria-hidden="true">·</span>
                <a href="/blog" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>Blog</a>
                <span aria-hidden="true">·</span>
                <a href="/about" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>About</a>
                <span aria-hidden="true">·</span>
                <a href="/terms" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>Terms &amp; Conditions</a>
                <span aria-hidden="true">·</span>
                <a href="/disclaimer" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>Disclaimer</a>
                <span aria-hidden="true">·</span>
                <a href="/privacy" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>Privacy Policy</a>
                <span aria-hidden="true">·</span>
                <span>© 2026 VMS Productions</span>
              </span>
            </footer>
          </div>
          </div>
        </main>

        {activeDrawer !== 'none' && (
          <Suspense fallback={null}>
            <StudioRightPanel />
          </Suspense>
        )}
      </div>

      {/* Canva-inspired fixed bottom mobile app dock (desktop hidden >= 901px) */}
      <nav className="mobile-app-dock" data-tour="nav-mobile" aria-label="Mobile app navigation">
        <button
          type="button"
          className="mobile-dock-tab"
          aria-current={activeStudioView === 'studio' && activeDrawer === 'none' ? 'page' : undefined}
          onClick={() => {
            goHome();
            setActiveDrawer('none');
          }}
        >
          <StudioHomeIcon size={18} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className="mobile-dock-tab"
          aria-current={
            (activeStudioView === 'tools' ||
              activeStudioView === 'folders' ||
              activeStudioView === 'favorites' ||
              activeStudioView === 'recent') &&
            activeDrawer === 'none'
              ? 'page'
              : undefined
          }
          onClick={() => {
            setActiveStudioView('tools');
            setActiveDrawer('none');
          }}
        >
          <CatalogGridIcon size={18} />
          <span>Tools</span>
        </button>

        <button
          type="button"
          className="mobile-dock-tab"
          aria-current={activeStudioView === 'vibe' && activeDrawer === 'none' ? 'page' : undefined}
          onClick={() => {
            setActiveStudioView('vibe');
            setActiveDrawer('none');
          }}
        >
          <VibeFlowIcon size={18} />
          <span>Vibe AI</span>
        </button>

        <button
          type="button"
          className="mobile-dock-tab"
          data-tour="ai-mobile"
          aria-pressed={activeDrawer === 'ai'}
          onClick={() => setActiveDrawer(activeDrawer === 'ai' ? 'none' : 'ai')}
        >
          <GuideCompassIcon size={18} />
          <span>Ask AI</span>
        </button>

        <button
          type="button"
          className="mobile-dock-tab"
          aria-pressed={activeDrawer === 'pipeline'}
          onClick={() => setActiveDrawer(activeDrawer === 'pipeline' ? 'none' : 'pipeline')}
        >
          <PipelineBridgeIcon size={18} />
          <span>Recipes</span>
          {pipelineSteps.length > 0 && (
            <span className="mobile-dock-badge">{pipelineSteps.length}</span>
          )}
        </button>
      </nav>

      <StudioGuideTutorial />
      <Suspense fallback={null}>
        <CommandPalette />
      </Suspense>
      <ToastStack />
    </div>
  );
};

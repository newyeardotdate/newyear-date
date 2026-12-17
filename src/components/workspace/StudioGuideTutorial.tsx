import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CloseCrossIcon, GuideCompassIcon } from '@/components/icons/AtelierIcons';
import { TOOLS_MANIFEST } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';

export const STUDIO_TOUR_STORAGE_KEY = 'newyear_studio_tour_v1';

interface TutorialStepSpec {
  id: string;
  title: string;
  hoverTip: string;
  desktopSelector: string;
  mobileSelector: string;
  whatToDo: string;
  whatNotToDo: string;
  howToAccess: string;
}

const TUTORIAL_STEPS: TutorialStepSpec[] = [
  {
    id: 'search',
    title: 'Search & Hover Any Tool',
    hoverTip: 'Move your cursor or finger across buttons & cards—everything runs instantly in browser RAM.',
    desktopSelector: '[data-tour="search"]',
    mobileSelector: '[data-tour="search"]',
    whatToDo: `Type a real task like "merge pdf", "heic to jpg", or "sql" to jump directly into any of ${TOOLS_MANIFEST.length} local tools.`,
    whatNotToDo: 'Do not look for login forms or paid plans—every tool and AI workflow is 100% free with zero accounts.',
    howToAccess: 'Top Search Bar anytime, or press Ctrl+K (Cmd+K on Mac) on desktop.',
  },
  {
    id: 'dropzone',
    title: 'Drop Files or Describe a Workflow',
    hoverTip: 'Hover over Hero Capabilities or drop PDFs, photos, CSVs, ZIPs, or videos right onto this canvas.',
    desktopSelector: '[data-tour="dropzone"]',
    mobileSelector: '[data-tour="dropzone"]',
    whatToDo: 'Drop a file or type a multi-step prompt (e.g. "strip GPS, convert JPG, compress under 500KB").',
    whatNotToDo: 'Do not close the browser tab while an active video, PDF, or WebGPU job is still running.',
    howToAccess: 'Home Workspace center canvas, Dropzone buttons, or Vibe Builder.',
  },
  {
    id: 'navigation',
    title: 'Switch Views & Custom Folders',
    hoverTip: 'Hover icons on the left rail (desktop) or tap tabs on the bottom dock (mobile) to navigate fast.',
    desktopSelector: '[data-tour="nav-desktop"]',
    mobileSelector: '[data-tour="nav-mobile"]',
    whatToDo: 'Jump between Home, Tools (14 hubs), Vibe AI, Saved bookmarks, and custom Folders.',
    whatNotToDo: 'Do not worry about losing bookmarks—your Saved tools, Folders, and Recipes persist locally in IndexedDB.',
    howToAccess: 'Left Icon Rail on desktop, or the 5-tab App Dock pinned to the bottom on phones.',
  },
  {
    id: 'ai',
    title: 'NewYear AI, CPU Rack & WebGPU LLM',
    hoverTip: 'Ask AI indexes dropped PDFs & CSVs offline and lets Chrome/Edge users run local Qwen 2.5 / Llama.',
    desktopSelector: '.studio-right-panel, [data-tour="ai-desktop"]',
    mobileSelector: '[data-tour="ai-mobile"]',
    whatToDo: 'Open Ask AI to chat with dropped files offline, or inspect CPU/GPU Rack to opt into WebGPU models.',
    whatNotToDo: 'Never paste sensitive keys into unknown cloud chatbots—here vector RAG runs locally on your CPU/GPU.',
    howToAccess: 'Click Local AI in the top bar (desktop) or tap Ask AI in the bottom dock (mobile).',
  },
  {
    id: 'privacy',
    title: 'Verify Zero-Upload Proof Anytime',
    hoverTip: 'Keep an eye on the green privacy indicator—it measures live outbound transfer bytes.',
    desktopSelector: '[data-tour="privacy"]',
    mobileSelector: '[data-tour="privacy"]',
    whatToDo: 'Tap the 0 B indicator anytime to audit network isolation proof, clear cache, or inspect your Vault.',
    whatNotToDo: 'Never send private tax PDFs, medical records, or IDs to upload servers when 0.00 B stays verified here.',
    howToAccess: 'Top-left 0 Bytes Uploaded pill (0 B badge on mobile), or the Vault tab inside the AI panel.',
  },
];

type ArrowDirection = 'up' | 'down' | 'left' | 'none';

interface LayoutGeometry {
  spotlight: { top: number; left: number; width: number; height: number } | null;
  card: { top: number; left: number; width: number };
  arrow: { top: number; left: number; dir: ArrowDirection };
}

function resolveFirstVisible(selectorGroup: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const parts = selectorGroup.split(',').map((s) => s.trim());
  for (const sel of parts) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

export const StudioGuideTutorial: React.FC = () => {
  const tourOpen = useWorkspaceStore((s) => s.tourOpen);
  const setTourOpen = useWorkspaceStore((s) => s.setTourOpen);
  const activeStudioView = useWorkspaceStore((s) => s.activeStudioView);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);

  const [stepIndex, setStepIndex] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const [geom, setGeom] = useState<LayoutGeometry>({
    spotlight: null,
    card: { top: 88, left: 16, width: 340 },
    arrow: { top: 56, left: 48, dir: 'up' },
  });

  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];

  const markFinished = useCallback(() => {
    try {
      localStorage.setItem(STUDIO_TOUR_STORAGE_KEY, 'done');
    } catch {
      // ignore storage errors
    }
    setTourOpen(false);
    setStepIndex(0);
  }, [setTourOpen]);

  const computeGeometry = useCallback(() => {
    if (typeof window === 'undefined' || !tourOpen) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 900;
    const cardWidth = Math.min(356, vw - 24);
    const estCardHeight = cardRef.current?.offsetHeight || 330;

    const selector = isMobile ? step.mobileSelector : step.desktopSelector;
    const target = resolveFirstVisible(selector);

    if (!target) {
      setGeom({
        spotlight: null,
        card: {
          top: Math.max(76, Math.round((vh - estCardHeight) / 2)),
          left: Math.round((vw - cardWidth) / 2),
          width: cardWidth,
        },
        arrow: { top: 0, left: 0, dir: 'none' },
      });
      return;
    }

    const r = target.getBoundingClientRect();
    const pad = 5;
    const spotlight = {
      top: Math.max(4, Math.round(r.top - pad)),
      left: Math.max(4, Math.round(r.left - pad)),
      width: Math.min(vw - 8, Math.round(r.width + pad * 2)),
      height: Math.min(vh - 8, Math.round(r.height + pad * 2)),
    };

    const targetCenterX = r.left + r.width / 2;

    // Desktop left rail sits on the far left edge: dock card right beside it with left-pointing arrow.
    if (!isMobile && step.id === 'navigation' && r.left < 140) {
      const cardLeft = Math.min(vw - cardWidth - 16, Math.round(r.right + 44));
      const cardTop = Math.max(82, Math.min(vh - estCardHeight - 20, Math.round(r.top + 28)));
      setGeom({
        spotlight,
        card: { top: cardTop, left: cardLeft, width: cardWidth },
        arrow: {
          top: Math.round(cardTop + 34),
          left: Math.round(r.right + 8),
          dir: 'left',
        },
      });
      return;
    }

    // Bottom dock or targets near lower half of screen: place card ABOVE target with DOWN arrow.
    const spaceBelow = vh - r.bottom;
    const placeAbove = spaceBelow < estCardHeight + 48 && r.top > estCardHeight + 42;

    const clampedLeft = Math.max(
      12,
      Math.min(vw - cardWidth - 12, Math.round(targetCenterX - cardWidth / 2)),
    );
    const arrowLeft = Math.max(18, Math.min(vw - 46, Math.round(targetCenterX - 15)));

    if (placeAbove) {
      const cardTop = Math.max(12, Math.round(r.top - estCardHeight - 40));
      setGeom({
        spotlight,
        card: { top: cardTop, left: clampedLeft, width: cardWidth },
        arrow: {
          top: Math.round(r.top - 36),
          left: arrowLeft,
          dir: 'down',
        },
      });
      return;
    }

    // Otherwise place card BELOW target with UP arrow pointing directly at the highlighted box.
    const cardTop = Math.max(
      12,
      Math.min(vh - estCardHeight - (isMobile ? 84 : 16), Math.round(r.bottom + 38)),
    );
    setGeom({
      spotlight,
      card: { top: cardTop, left: clampedLeft, width: cardWidth },
      arrow: {
        top: Math.round(r.bottom + 5),
        left: arrowLeft,
        dir: 'up',
      },
    });
  }, [tourOpen, step]);

  // Ensure Step 2 (dropzone) has Studio home visible if user launches Guide while browsing another tab.
  useEffect(() => {
    if (!tourOpen) return;
    if (step.id === 'dropzone' && activeStudioView !== 'studio') {
      setActiveStudioView('studio');
    }
  }, [tourOpen, step.id, activeStudioView, setActiveStudioView]);

  useLayoutEffect(() => {
    if (!tourOpen) return;
    const isMobile = window.innerWidth <= 900;
    const selector = isMobile ? step.mobileSelector : step.desktopSelector;
    const target = resolveFirstVisible(selector);
    if (target && step.id === 'dropzone') {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const raf = requestAnimationFrame(computeGeometry);
    const t = setTimeout(computeGeometry, 180);
    window.addEventListener('resize', computeGeometry, { passive: true });
    window.addEventListener('scroll', computeGeometry, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      window.removeEventListener('resize', computeGeometry);
      window.removeEventListener('scroll', computeGeometry, true);
    };
  }, [tourOpen, stepIndex, step, computeGeometry]);

  useEffect(() => {
    if (!tourOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markFinished();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < TUTORIAL_STEPS.length - 1) setStepIndex((i) => i + 1);
        else markFinished();
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tourOpen, stepIndex, markFinished]);

  if (!tourOpen) return null;

  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div className="tour-overlay-layer" role="dialog" aria-modal="false" aria-label="Interactive Studio Guide">
      {geom.spotlight && (
        <div
          className="tour-spotlight-ring"
          aria-hidden="true"
          style={{
            top: geom.spotlight.top,
            left: geom.spotlight.left,
            width: geom.spotlight.width,
            height: geom.spotlight.height,
          }}
        />
      )}

      {geom.arrow.dir !== 'none' && (
        <div
          className={`tour-pointer-arrow is-${geom.arrow.dir}`}
          aria-hidden="true"
          style={{ top: geom.arrow.top, left: geom.arrow.left }}
        >
          {geom.arrow.dir === 'up' && (
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
              <path d="M15 26V5M15 5L8.5 11.5M15 5L21.5 11.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {geom.arrow.dir === 'down' && (
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
              <path d="M15 4V25M15 25L8.5 18.5M15 25L21.5 18.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {geom.arrow.dir === 'left' && (
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
              <path d="M26 15H5M5 15L11.5 8.5M5 15L11.5 21.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      )}

      <div
        ref={cardRef}
        className="tour-coach-card"
        style={{
          top: geom.card.top,
          left: geom.card.left,
          width: geom.card.width,
        }}
      >
        <div className="tour-card-head">
          <span className="sunshine-pill">
            <GuideCompassIcon size={12} />
            Hover Guide · {stepIndex + 1} / {TUTORIAL_STEPS.length}
          </span>
          <button
            type="button"
            className="icon-circle-btn"
            style={{ width: 28, height: 28 }}
            aria-label="Close Studio guide"
            onClick={markFinished}
          >
            <CloseCrossIcon size={14} />
          </button>
        </div>

        <div>
          <h2 className="tour-card-title">{step.title}</h2>
          <p className="tour-card-hover-tip">{step.hoverTip}</p>
        </div>

        <ul className="tour-rule-list">
          <li>
            <span className="tour-badge-do">Do</span>
            <span>{step.whatToDo}</span>
          </li>
          <li>
            <span className="tour-badge-dont">Don&apos;t</span>
            <span>{step.whatNotToDo}</span>
          </li>
          <li>
            <span className="tour-badge-access">Access</span>
            <span>{step.howToAccess}</span>
          </li>
        </ul>

        <div className="tour-card-foot">
          <button type="button" className="tour-skip-btn" onClick={markFinished}>
            Skip
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {stepIndex > 0 && (
              <button
                type="button"
                className="pill-btn"
                style={{ height: 30, fontSize: '0.75rem', padding: '0 11px' }}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                ← Back
              </button>
            )}
            <button
              type="button"
              className="pill-btn-primary"
              style={{ height: 31, fontSize: '0.76rem', padding: '0 14px' }}
              onClick={() => {
                if (isLast) markFinished();
                else setStepIndex((i) => i + 1);
              }}
            >
              {isLast ? 'Start Exploring ✓' : 'Next →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

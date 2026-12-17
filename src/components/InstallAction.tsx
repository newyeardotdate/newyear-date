import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { usePwaInstall } from '@/hooks/usePwaInstall';

const DownloadAppIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.5v10.5" />
    <path d="M7.5 10.5 12 15l4.5-4.5" />
    <path d="M4.5 16.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2" />
  </svg>
);

const IosShareGlyph: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'inline-block', verticalAlign: '-2px' }}>
    <path d="M12 3v11" />
    <path d="M8 7l4-4 4 4" />
    <path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);

export const InstallAction: React.FC = () => {
  const { isStandalone, isIosSafari, canPromptNative, guideOpen, guideKind, setGuideOpen, triggerInstall } = usePwaInstall();

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen, setGuideOpen]);

  if (isStandalone) return null;

  const isIosMode = guideKind === 'ios' || isIosSafari;

  return (
    <>
      <button
        type="button"
        className="pill-btn install-app-btn"
        onClick={() => void triggerInstall()}
        aria-label="Install App"
        title={canPromptNative ? 'Install newyear.date as an app' : 'How to install newyear.date'}
      >
        <DownloadAppIcon size={14} />
        <span>Install App</span>
      </button>

      {guideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pwa-guide-backdrop"
            role="presentation"
            onClick={() => setGuideOpen(false)}
          >
            <div
              className="pwa-guide-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-install-guide-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="pwa-guide-badge">APP</span>
                  <h2 id="pwa-install-guide-title" style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                    Install newyear.date
                  </h2>
                </div>
                <button
                  type="button"
                  className="icon-circle-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => setGuideOpen(false)}
                  aria-label="Close install instructions"
                >
                  ×
                </button>
              </div>

              {isIosMode ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Add newyear.date to your iPhone or iPad Home Screen to open it in standalone app mode:
                  </p>
                  <ol className="pwa-install-steps">
                    <li>
                      Tap <strong>Share</strong> <IosShareGlyph /> in Safari&apos;s toolbar.
                    </li>
                    <li>
                      Scroll down and select <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong>, then launch <strong>newyear.date</strong> from your Home Screen.
                    </li>
                  </ol>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Install newyear.date directly from your browser bar for a dedicated standalone window:
                  </p>
                  <ol className="pwa-install-steps">
                    <li>
                      In Chrome, Edge, or Brave, click the <strong>Install</strong> icon inside the address bar or open the browser menu and select <strong>Install newyear.date</strong>.
                    </li>
                    <li>
                      On iPhone or iPad Safari, open <strong>Share → Add to Home Screen</strong> to launch from your Home Screen.
                    </li>
                  </ol>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
                <button
                  type="button"
                  className="pill-btn-primary"
                  style={{ height: 34, padding: '0 16px', fontSize: '0.82rem' }}
                  onClick={() => setGuideOpen(false)}
                >
                  Got it
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

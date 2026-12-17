import React from 'react';
import { CheckSealIcon, CloseCrossIcon } from '@/components/icons/AtelierIcons';
import { useWorkspaceStore } from '@/state/workspace.store';

/**
 * Subtle, non-blocking corner toast stack (Blueprint Point 46).
 * Anchored bottom-right so it never covers panel tabs or top controls.
 */
export const ToastStack: React.FC = () => {
  const toasts = useWorkspaceStore((s) => s.toasts);
  const dismissToast = useWorkspaceStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 18,
        right: 20,
        zIndex: 65,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        pointerEvents: 'none',
        maxWidth: 320,
      }}
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'var(--glass-90)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
            color: 'var(--text-primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ marginTop: 2 }}>
              <CheckSealIcon size={15} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.8rem' }}>{toast.title}</div>
              {toast.detail && (
                <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                  {toast.detail}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(toast.id)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 2,
              display: 'inline-flex',
            }}
          >
            <CloseCrossIcon size={12} />
          </button>
        </div>
      ))}
    </div>
  );
};

import { useCallback, useEffect, useState } from 'react';

type VendorDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type VendorElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function readNativeFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as VendorDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export interface UseFullscreenState {
  isFullscreen: boolean;
  isExpandedFallback: boolean;
  isActive: boolean;
  toggleFullscreen: () => Promise<void>;
  exitExpandedFallback: () => void;
}

export function useFullscreen(): UseFullscreenState {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [isExpandedFallback, setIsExpandedFallback] = useState<boolean>(false);

  useEffect(() => {
    const syncState = () => {
      const native = readNativeFullscreen();
      setIsNativeFullscreen(native);
      if (native) setIsExpandedFallback(false);
    };

    syncState();
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isExpandedFallback && !readNativeFullscreen()) {
        setIsExpandedFallback(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isExpandedFallback]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('is-zen-fullscreen', isExpandedFallback);
    return () => {
      document.documentElement.classList.remove('is-zen-fullscreen');
    };
  }, [isExpandedFallback]);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const doc = document as VendorDocument;
    const root = document.documentElement as VendorElement;

    if (readNativeFullscreen()) {
      try {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await Promise.resolve(doc.webkitExitFullscreen());
        }
      } catch {
        setIsExpandedFallback(false);
      }
      return;
    }

    if (isExpandedFallback) {
      setIsExpandedFallback(false);
      return;
    }

    try {
      const canTryNative = doc.fullscreenEnabled !== false;
      if (canTryNative && typeof root.requestFullscreen === 'function') {
        await Promise.race([
          root.requestFullscreen().catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, 180)),
        ]);
        if (readNativeFullscreen()) return;
      } else if (canTryNative && typeof root.webkitRequestFullscreen === 'function') {
        await Promise.race([
          Promise.resolve(root.webkitRequestFullscreen()).catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, 180)),
        ]);
        if (readNativeFullscreen()) return;
      }
    } catch {
      // Browsers such as iOS Safari or restricted embeds may reject Fullscreen API; fall back gracefully.
    }

    setIsExpandedFallback(true);
  }, [isExpandedFallback]);

  const exitExpandedFallback = useCallback(() => {
    setIsExpandedFallback(false);
  }, []);

  return {
    isFullscreen: isNativeFullscreen,
    isExpandedFallback,
    isActive: isNativeFullscreen || isExpandedFallback,
    toggleFullscreen,
    exitExpandedFallback,
  };
}

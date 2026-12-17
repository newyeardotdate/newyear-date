import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const byMedia = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  const byIos = nav.standalone === true;
  return byMedia || byIos;
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isAppleTouch =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && (window.navigator.maxTouchPoints ?? 0) > 1);
  if (!isAppleTouch) return false;
  // Exclude third-party iOS browsers where Safari's Share -> Add to Home Screen flow differs,
  // while still supporting Safari & iPadOS WebKit cleanly.
  const isCriOS = /crios|fxios|edgios|opios/i.test(ua);
  return !isCriOS;
}

export interface UsePwaInstallState {
  isStandalone: boolean;
  isIosSafari: boolean;
  canPromptNative: boolean;
  guideOpen: boolean;
  guideKind: 'ios' | 'browser' | null;
  setGuideOpen: (open: boolean) => void;
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'guide' | 'standalone'>;
}

export function usePwaInstall(): UsePwaInstallState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isIosSafari, setIsIosSafari] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [guideKind, setGuideKind] = useState<'ios' | 'browser' | null>(null);

  useEffect(() => {
    setIsStandalone(detectStandalone());
    setIsIosSafari(detectIosSafari());

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setGuideOpen(false);
    };

    const media = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayChange = () => {
      setIsStandalone(detectStandalone());
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    media?.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media?.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (detectStandalone()) {
      setIsStandalone(true);
      return 'standalone' as const;
    }

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        if (choice?.outcome === 'accepted') {
          setIsStandalone(true);
          return 'accepted' as const;
        }
        return 'dismissed' as const;
      } catch {
        setDeferredPrompt(null);
      }
    }

    if (isIosSafari) {
      setGuideKind('ios');
      setGuideOpen(true);
      return 'guide' as const;
    }

    setGuideKind('browser');
    setGuideOpen(true);
    return 'guide' as const;
  }, [deferredPrompt, isIosSafari]);

  return {
    isStandalone,
    isIosSafari,
    canPromptNative: deferredPrompt !== null,
    guideOpen,
    guideKind,
    setGuideOpen,
    triggerInstall,
  };
}

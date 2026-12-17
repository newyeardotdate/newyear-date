export type DetectedOs = 'windows' | 'macos' | 'ios' | 'android' | 'linux' | 'chromeos' | 'unknown';
export type DeviceClass = 'mobile' | 'tablet' | 'desktop';

export interface SystemBrainProfile {
  os: DetectedOs;
  osLabel: string;
  deviceClass: DeviceClass;
  isTouch: boolean;
  shortcutModifier: '⌘' | 'Ctrl';
  viewportWidth: number;
}

export interface HardwareCapabilities extends SystemBrainProfile {
  hasWebGPU: boolean;
  maxWebGPUBufferMB: number | null;
  deviceMemoryGB: number | null;
  hardwareConcurrency: number;
  crossOriginIsolated: boolean;
  recommendedBackend: 'webgpu' | 'wasm-mt' | 'wasm-st';
  recommendedWorkerPoolSize: number;
  maxRecommendedBatchMB: number;
}

/**
 * Synchronous OS, device-class, and touch-capability detection brain.
 * Adapts shortcuts, layout attributes, memory caps, and WebGPU tiers to Windows, macOS, Linux, iOS, and Android.
 */
export function detectSystemBrain(): SystemBrainProfile {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      os: 'unknown',
      osLabel: 'Desktop',
      deviceClass: 'desktop',
      isTouch: false,
      shortcutModifier: 'Ctrl',
      viewportWidth: 1280,
    };
  }

  const uaDataPlatform = (
    navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } }
  ).userAgentData?.platform?.toLowerCase();
  const ua = navigator.userAgent.toLowerCase();
  const plat = (uaDataPlatform || navigator.platform || '').toLowerCase();
  const maxTouch = navigator.maxTouchPoints ?? 0;

  let os: DetectedOs = 'unknown';
  if (/iphone|ipad|ipod/.test(ua) || (plat.includes('mac') && maxTouch > 1)) {
    os = 'ios';
  } else if (/android/.test(ua)) {
    os = 'android';
  } else if (/cros/.test(ua)) {
    os = 'chromeos';
  } else if (plat.includes('win') || /windows/.test(ua)) {
    os = 'windows';
  } else if (plat.includes('mac') || /mac os x|macintosh/.test(ua)) {
    os = 'macos';
  } else if (plat.includes('linux') || /linux|x11/.test(ua)) {
    os = 'linux';
  }

  const osLabels: Record<DetectedOs, string> = {
    windows: 'Windows',
    macos: 'macOS',
    ios: 'iOS / iPadOS',
    android: 'Android',
    linux: 'Linux',
    chromeos: 'ChromeOS',
    unknown: 'Browser',
  };

  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isTouch = maxTouch > 0 || coarse || os === 'ios' || os === 'android';
  const viewportWidth = window.innerWidth || 1280;

  let deviceClass: DeviceClass = 'desktop';
  if (viewportWidth <= 767 || (isTouch && (os === 'ios' || os === 'android') && viewportWidth < 820)) {
    deviceClass = 'mobile';
  } else if (viewportWidth <= 1080 && isTouch) {
    deviceClass = 'tablet';
  }

  const shortcutModifier: '⌘' | 'Ctrl' = os === 'macos' || os === 'ios' ? '⌘' : 'Ctrl';

  return {
    os,
    osLabel: osLabels[os],
    deviceClass,
    isTouch,
    shortcutModifier,
    viewportWidth,
  };
}

/** Stamps live OS, device-class, and touch attributes onto <html> for adaptive styling. */
export function applySystemBrainToDocument(profile: SystemBrainProfile = detectSystemBrain()): SystemBrainProfile {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.os = profile.os;
    root.dataset.device = profile.deviceClass;
    root.dataset.touch = profile.isTouch ? 'true' : 'false';
  }
  return profile;
}

/**
 * Runtime hardware capability & OS brain probing.
 * Selects WebGPU vs multi-threaded WASM vs single-threaded WASM and scales RAM batch limits safely per OS/device.
 */
export async function probeHardwareCapabilities(): Promise<HardwareCapabilities> {
  const brain = applySystemBrainToDocument();
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const cores = nav?.hardwareConcurrency ?? 4;
  const deviceMemoryGB =
    nav && 'deviceMemory' in nav ? Number((nav as Navigator & { deviceMemory?: number }).deviceMemory) : null;
  const crossOriginIsolated = typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated);

  let hasWebGPU = false;
  let maxWebGPUBufferMB: number | null = null;

  if (nav && 'gpu' in nav) {
    try {
      const gpu = (
        nav as Navigator & {
          gpu?: { requestAdapter: () => Promise<{ limits?: { maxBufferSize?: number } } | null> };
        }
      ).gpu;
      const adapter = await gpu?.requestAdapter();
      if (adapter) {
        hasWebGPU = true;
        if (adapter.limits?.maxBufferSize) {
          maxWebGPUBufferMB = Math.round(adapter.limits.maxBufferSize / (1024 * 1024));
        }
      }
    } catch {
      hasWebGPU = false;
    }
  }

  const recommendedBackend: HardwareCapabilities['recommendedBackend'] = hasWebGPU
    ? 'webgpu'
    : crossOriginIsolated
      ? 'wasm-mt'
      : 'wasm-st';

  const isLowRam = Boolean(deviceMemoryGB && deviceMemoryGB <= 4);
  const recommendedWorkerPoolSize =
    brain.deviceClass === 'mobile'
      ? Math.max(1, Math.min(2, cores - 1))
      : Math.max(1, Math.min(cores - 1, isLowRam ? 2 : 4));

  const maxRecommendedBatchMB =
    brain.deviceClass === 'mobile' || brain.os === 'ios'
      ? 75
      : brain.deviceClass === 'tablet'
        ? 125
        : isLowRam
          ? 150
          : 500;

  return {
    ...brain,
    hasWebGPU,
    maxWebGPUBufferMB,
    deviceMemoryGB,
    hardwareConcurrency: cores,
    crossOriginIsolated,
    recommendedBackend,
    recommendedWorkerPoolSize,
    maxRecommendedBatchMB,
  };
}

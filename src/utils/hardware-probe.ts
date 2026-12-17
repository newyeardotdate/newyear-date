export interface HardwareCapabilities {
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
 * Runtime hardware capability probing (Blueprint Point 22 & 94).
 * Selects WebGPU vs multi-threaded WASM vs single-threaded WASM and caps batch sizes safely.
 */
export async function probeHardwareCapabilities(): Promise<HardwareCapabilities> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const cores = nav?.hardwareConcurrency ?? 4;
  const deviceMemoryGB =
    nav && 'deviceMemory' in nav ? Number((nav as Navigator & { deviceMemory?: number }).deviceMemory) : null;
  const crossOriginIsolated = typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated);

  let hasWebGPU = false;
  let maxWebGPUBufferMB: number | null = null;

  if (nav && 'gpu' in nav) {
    try {
      const gpu = (nav as Navigator & { gpu?: { requestAdapter: () => Promise<{ limits?: { maxBufferSize?: number } } | null> } }).gpu;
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

  const recommendedWorkerPoolSize = Math.max(1, Math.min(cores - 1, deviceMemoryGB && deviceMemoryGB <= 4 ? 2 : 4));
  const maxRecommendedBatchMB = deviceMemoryGB && deviceMemoryGB <= 4 ? 150 : 500;

  return {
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

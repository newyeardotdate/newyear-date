import type { KnowledgeCard } from '../knowledge/build-index';
import type { ForgeLlmTier } from '../workers/llm.worker';
import type { RagSearchHit } from '../workers/rag.worker';
import {
  buildDeterministicAction,
  parseAndValidateLLMResponse,
  type ValidatedForgeAIResponse,
} from './action-router';
import { queryOfflineRag, type LocalRagDocument } from '../../engines/local-rag-engine';

export interface ForgeAiHardwareReport {
  hasWebGpu: boolean;
  supportsF16: boolean;
  precisionMode: 'q4f16_1' | 'q4f32_1' | 'cpu-wasm';
  gpuVendor: string;
  gpuArchitecture: string;
  gpuDescription: string;
  maxBufferMB: number | null;
  maxWorkgroupX: number | null;
  deviceMemoryGb: number | null;
  cpuCores: number;
  crossOriginIsolated: boolean;
  capacitorUsageMB: number | null;
  capacitorQuotaMB: number | null;
  recommendedTier: ForgeLlmTier | 'deterministic-fallback';
  reason: string;
}

export interface ForgeAiCapacitorStatus {
  cachedTiers: Record<ForgeLlmTier, boolean>;
  loadedModelId: string | null;
  precision: 'q4f16_1' | 'q4f32_1';
}

export interface ForgeAiBenchmarkResult {
  modelId: string;
  precision: 'q4f16_1' | 'q4f32_1';
  firstTokenMs: number;
  totalMs: number;
  tokenCount: number;
  tokensPerSec: number;
  sampleText: string;
}

export interface ForgeAiTurnResult {
  validated: ValidatedForgeAIResponse;
  ragHits: RagSearchHit[];
  docCitations: { docName: string; index: number; excerpt: string; score: number }[];
  ragMode: 'hybrid-vector' | 'bm25-minisearch';
  llmUsed: boolean;
  modelId?: string;
  precision?: string;
  tokensPerSec?: number;
  latencyMs: number;
}

let ragWorker: Worker | null = null;
let llmWorker: Worker | null = null;
let llmReadyTier: ForgeLlmTier | null = null;
let llmLoadedModelId: string | null = null;
let llmPrecision: 'q4f16_1' | 'q4f32_1' = 'q4f16_1';
let embeddingsActive = false;

function getOrCreateLlmWorker(): Worker {
  if (!llmWorker) {
    llmWorker = new Worker(new URL('../workers/llm.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return llmWorker;
}

async function readStorageCapacitorEstimate(): Promise<{ usageMB: number | null; quotaMB: number | null }> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageMB: typeof est.usage === 'number' ? Math.round(est.usage / (1024 * 1024)) : null,
        quotaMB: typeof est.quota === 'number' ? Math.round(est.quota / (1024 * 1024)) : null,
      };
    }
  } catch {
    // ignore
  }
  return { usageMB: null, quotaMB: null };
}

export async function detectForgeAiCapabilities(): Promise<ForgeAiHardwareReport> {
  const cpuCores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const crossOriginIsolated = typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated);
  const mem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 0) || null
      : null;
  const storageEst = await readStorageCapacitorEstimate();

  if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
    return {
      hasWebGpu: false,
      supportsF16: false,
      precisionMode: 'cpu-wasm',
      gpuVendor: 'CPU Fallback',
      gpuArchitecture: 'WASM SIMD',
      gpuDescription: 'No WebGPU adapter exposed',
      maxBufferMB: null,
      maxWorkgroupX: null,
      deviceMemoryGb: mem,
      cpuCores,
      crossOriginIsolated,
      capacitorUsageMB: storageEst.usageMB,
      capacitorQuotaMB: storageEst.quotaMB,
      recommendedTier: 'deterministic-fallback',
      reason: 'WebGPU unavailable: CPU Worker Rack + local MiniSearch/BM25 RAG active.',
    };
  }

  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      return {
        hasWebGpu: false,
        supportsF16: false,
        precisionMode: 'cpu-wasm',
        gpuVendor: 'CPU Fallback',
        gpuArchitecture: 'WASM SIMD',
        gpuDescription: 'Adapter request returned null',
        maxBufferMB: null,
        maxWorkgroupX: null,
        deviceMemoryGb: mem,
        cpuCores,
        crossOriginIsolated,
        capacitorUsageMB: storageEst.usageMB,
        capacitorQuotaMB: storageEst.quotaMB,
        recommendedTier: 'deterministic-fallback',
        reason: 'No active WebGPU GPU adapter found: running instant CPU Worker Rack RAG.',
      };
    }

    const supportsF16 = Boolean(adapter.features?.has('shader-f16'));
    const precisionMode: 'q4f16_1' | 'q4f32_1' = supportsF16 ? 'q4f16_1' : 'q4f32_1';
    const info = (adapter as unknown as { info?: { vendor?: string; architecture?: string; description?: string; device?: string } }).info;
    const gpuVendor = info?.vendor ? info.vendor.toUpperCase() : 'WebGPU Adapter';
    const gpuArchitecture = info?.architecture || 'Unified Compute';
    const gpuDescription = info?.description || info?.device || `${gpuVendor} ${gpuArchitecture}`.trim();
    const maxBufferMB = adapter.limits?.maxBufferSize
      ? Math.round(adapter.limits.maxBufferSize / (1024 * 1024))
      : null;
    const maxWorkgroupX = adapter.limits?.maxComputeWorkgroupSizeX ?? null;

    if (mem !== null && mem < 4) {
      return {
        hasWebGpu: true,
        supportsF16,
        precisionMode,
        gpuVendor,
        gpuArchitecture,
        gpuDescription,
        maxBufferMB,
        maxWorkgroupX,
        deviceMemoryGb: mem,
        cpuCores,
        crossOriginIsolated,
        capacitorUsageMB: storageEst.usageMB,
        capacitorQuotaMB: storageEst.quotaMB,
        recommendedTier: 'lite',
        reason: `WebGPU hardware (${gpuVendor}, ${precisionMode}) ready for Qwen 2.5 0.5B Lite or instant CPU Rack RAG.`,
      };
    }

    const recommendedTier: ForgeLlmTier = mem !== null && mem >= 8 && (maxBufferMB ?? 512) >= 1024 ? 'pro' : 'balanced';

    return {
      hasWebGpu: true,
      supportsF16,
      precisionMode,
      gpuVendor,
      gpuArchitecture,
      gpuDescription,
      maxBufferMB,
      maxWorkgroupX,
      deviceMemoryGb: mem,
      cpuCores,
      crossOriginIsolated,
      capacitorUsageMB: storageEst.usageMB,
      capacitorQuotaMB: storageEst.quotaMB,
      recommendedTier,
      reason: `WebGPU hardware ready (${gpuVendor} · ${precisionMode}) for local Qwen 2.5 / Llama quant inference.`,
    };
  } catch {
    return {
      hasWebGpu: false,
      supportsF16: false,
      precisionMode: 'cpu-wasm',
      gpuVendor: 'CPU Fallback',
      gpuArchitecture: 'WASM',
      gpuDescription: 'WebGPU probe blocked by browser policy',
      maxBufferMB: null,
      maxWorkgroupX: null,
      deviceMemoryGb: mem,
      cpuCores,
      crossOriginIsolated,
      capacitorUsageMB: storageEst.usageMB,
      capacitorQuotaMB: storageEst.quotaMB,
      recommendedTier: 'deterministic-fallback',
      reason: 'WebGPU probe blocked: instant CPU Rack hybrid RAG stays active.',
    };
  }
}

function getRagWorker(): Worker {
  if (!ragWorker) {
    ragWorker = new Worker(new URL('../workers/rag.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return ragWorker;
}

function callRagWorker<T>(
  payload: Record<string, unknown>,
  onProgress?: (info: { progress?: number; text?: string }) => void,
): Promise<T> {
  const worker = getRagWorker();
  const id = `rag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return new Promise<T>((resolve, reject) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      if (data.type === 'progress') {
        onProgress?.({ progress: data.progress, text: data.text });
        return;
      }
      worker.removeEventListener('message', onMsg);
      if (data.ok) resolve(data as T);
      else reject(new Error(data.error || 'RAG worker failed'));
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ id, ...payload });
  });
}

export async function initForgeRagIndex(): Promise<{ cardCount: number; cachedVectors: number }> {
  return await callRagWorker<{ cardCount: number; cachedVectors: number }>({ type: 'init' });
}

export async function enableNeuralRagEmbeddings(
  onProgress?: (info: { progress?: number; text?: string }) => void,
): Promise<{ cardCount: number; cachedVectors: number }> {
  const res = await callRagWorker<{ cardCount: number; cachedVectors: number }>(
    { type: 'enableEmbeddings' },
    onProgress,
  );
  embeddingsActive = true;
  return res;
}

export function isEmbeddingsEnabled(): boolean {
  return embeddingsActive;
}

export function getLoadedLlmTier(): ForgeLlmTier | null {
  return llmReadyTier;
}

export function getLoadedLlmInfo(): { tier: ForgeLlmTier | null; modelId: string | null; precision: 'q4f16_1' | 'q4f32_1' } {
  return {
    tier: llmReadyTier,
    modelId: llmLoadedModelId,
    precision: llmPrecision,
  };
}

export async function probeAiCapacitorCache(): Promise<ForgeAiCapacitorStatus> {
  const worker = getOrCreateLlmWorker();
  const id = `llm-probe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return await new Promise<ForgeAiCapacitorStatus>((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      worker.removeEventListener('message', onMsg);
      if (data.ok) {
        resolve({
          cachedTiers: data.cachedTiers,
          loadedModelId: data.loadedModelId ?? null,
          precision: data.precision ?? 'q4f16_1',
        });
      } else {
        resolve({
          cachedTiers: { lite: false, balanced: false, pro: false, llama: false, llama3b: false },
          loadedModelId: llmLoadedModelId,
          precision: llmPrecision,
        });
      }
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ id, type: 'probe_cache' });
  });
}

export async function benchmarkWebGpuCapacitor(
  tier?: ForgeLlmTier,
  preferF16?: boolean,
  onProgress?: (report: { progress: number; text: string }) => void,
): Promise<ForgeAiBenchmarkResult> {
  const worker = getOrCreateLlmWorker();
  const targetTier = tier ?? llmReadyTier ?? 'lite';
  const id = `llm-bench-${Date.now()}`;
  return await new Promise<ForgeAiBenchmarkResult>((resolve, reject) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      if (data.type === 'progress') {
        onProgress?.({ progress: data.progress ?? 0, text: data.text || 'Warming WebGPU shader pipeline...' });
        return;
      }
      worker.removeEventListener('message', onMsg);
      if (data.ok) {
        llmReadyTier = targetTier;
        llmLoadedModelId = String(data.modelId || '');
        llmPrecision = data.precision || 'q4f16_1';
        resolve({
          modelId: llmLoadedModelId,
          precision: llmPrecision,
          firstTokenMs: Number(data.firstTokenMs || 0),
          totalMs: Number(data.totalMs || 0),
          tokenCount: Number(data.tokenCount || 0),
          tokensPerSec: Number(data.tokensPerSec || 0),
          sampleText: String(data.sampleText || ''),
        });
      } else {
        reject(new Error(data.error || 'Capacitor benchmark failed'));
      }
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ id, type: 'benchmark', tier: targetTier, preferF16 });
  });
}

export async function interruptForgeAi(): Promise<void> {
  if (!llmWorker) return;
  const id = `llm-abort-${Date.now()}`;
  await new Promise<void>((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.id === id) {
        llmWorker?.removeEventListener('message', onMsg);
        resolve();
      }
    };
    llmWorker!.addEventListener('message', onMsg);
    llmWorker!.postMessage({ id, type: 'abort' });
  });
}

export async function resetForgeAiKvCache(): Promise<void> {
  if (!llmWorker) return;
  const id = `llm-reset-${Date.now()}`;
  await new Promise<void>((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.id === id) {
        llmWorker?.removeEventListener('message', onMsg);
        resolve();
      }
    };
    llmWorker!.addEventListener('message', onMsg);
    llmWorker!.postMessage({ id, type: 'reset' });
  });
}

export async function purgeWebGpuModelCache(tier: ForgeLlmTier): Promise<Record<ForgeLlmTier, boolean>> {
  const worker = getOrCreateLlmWorker();
  const id = `llm-purge-${Date.now()}`;
  return await new Promise<Record<ForgeLlmTier, boolean>>((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      worker.removeEventListener('message', onMsg);
      if (llmReadyTier === tier) {
        llmReadyTier = null;
        llmLoadedModelId = null;
      }
      resolve(
        data.cachedTiers || { lite: false, balanced: false, pro: false, llama: false, llama3b: false },
      );
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ id, type: 'purge_cache', tier });
  });
}

export async function synthesizeVibeWithLocalLlm(
  prompt: string,
  candidates: {
    id: string;
    name: string;
    acceptedInputs: string[];
    outputType: string;
    defaultParams: Record<string, unknown>;
  }[],
): Promise<string | null> {
  if (!llmWorker || !llmReadyTier) return null;
  const id = `vibe-llm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return await new Promise<string | null>((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      llmWorker?.removeEventListener('message', onMsg);
      resolve(data.ok ? String(data.fullText || '') : null);
    };
    llmWorker!.addEventListener('message', onMsg);
    llmWorker!.postMessage({
      id,
      type: 'vibe_workflow',
      tier: llmReadyTier,
      preferF16: llmPrecision === 'q4f16_1',
      query: prompt,
      candidateSchemas: candidates,
    });
  });
}

export async function enableWebGpuLlm(
  tier: ForgeLlmTier,
  onProgress: (report: { progress: number; text: string }) => void,
  preferF16?: boolean,
): Promise<string> {
  const worker = getOrCreateLlmWorker();
  const id = `llm-init-${Date.now()}`;
  return await new Promise<string>((resolve, reject) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      if (data.type === 'progress') {
        onProgress({ progress: data.progress ?? 0, text: data.text || 'Charging Capacitor shards...' });
        return;
      }
      worker.removeEventListener('message', onMsg);
      if (data.ok) {
        llmReadyTier = tier;
        llmLoadedModelId = String(data.modelId || tier);
        llmPrecision = data.precision || 'q4f16_1';
        resolve(llmLoadedModelId);
      } else {
        reject(new Error(data.error || 'WebGPU LLM load failed'));
      }
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ id, type: 'init', tier, preferF16 });
  });
}

export async function unloadWebGpuLlm(): Promise<void> {
  if (!llmWorker) {
    llmReadyTier = null;
    llmLoadedModelId = null;
    return;
  }
  const id = `llm-unload-${Date.now()}`;
  await new Promise<void>((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.id === id) {
        llmWorker?.removeEventListener('message', onMsg);
        resolve();
      }
    };
    llmWorker!.addEventListener('message', onMsg);
    llmWorker!.postMessage({ id, type: 'unload' });
  });
  llmReadyTier = null;
  llmLoadedModelId = null;
}

export async function askForgeAi(params: {
  query: string;
  documents: LocalRagDocument[];
  droppedExtensions: string[];
  onTokenStream?: (partialText: string, metrics?: { tokenCount: number; tokensPerSec: number }) => void;
}): Promise<ForgeAiTurnResult> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const [kbRes, docRag] = await Promise.all([
    callRagWorker<{
      hits: RagSearchHit[];
      mode: 'hybrid-vector' | 'bm25-minisearch';
      latencyMs: number;
    }>({
      type: 'search',
      query: params.query,
      topK: 5,
      droppedExtensions: params.droppedExtensions,
    }),
    Promise.resolve(queryOfflineRag(params.query, params.documents)),
  ]);

  const ragCards: KnowledgeCard[] = kbRes.hits.map((h) => h.card);
  const citationTags = [
    ...docRag.citations.map((c) => `${c.docName}#${c.index}`),
    ...ragCards.slice(0, 2).map((c) => c.toolSlug),
  ];

  if (llmWorker && llmReadyTier) {
    const id = `llm-gen-${Date.now()}`;
    try {
      const workspaceSummary =
        params.documents.length > 0
          ? params.documents.map((d) => `${d.name} (${d.text.slice(0, 140)}...)`).join('; ')
          : undefined;

      const genResult = await new Promise<{
        fullText: string;
        tokensPerSec?: number;
        precision?: string;
        modelId?: string;
      }>((resolve, reject) => {
        const onMsg = (ev: MessageEvent) => {
          const data = ev.data;
          if (!data || data.id !== id) return;
          if (data.type === 'token') {
            params.onTokenStream?.(String(data.text || ''), {
              tokenCount: Number(data.tokenCount || 0),
              tokensPerSec: Number(data.tokensPerSec || 0),
            });
            return;
          }
          llmWorker?.removeEventListener('message', onMsg);
          if (data.ok) {
            resolve({
              fullText: String(data.fullText || ''),
              tokensPerSec: typeof data.tokensPerSec === 'number' ? data.tokensPerSec : undefined,
              precision: data.precision,
              modelId: data.modelId,
            });
          } else {
            reject(new Error(data.error || 'Generation failed'));
          }
        };
        llmWorker!.addEventListener('message', onMsg);
        llmWorker!.postMessage({
          id,
          type: 'generate',
          tier: llmReadyTier,
          preferF16: llmPrecision === 'q4f16_1',
          query: params.query,
          ragCards,
          workspaceSummary,
        });
      });

      const validated = parseAndValidateLLMResponse(genResult.fullText, citationTags);
      return {
        validated,
        ragHits: kbRes.hits,
        docCitations: docRag.citations,
        ragMode: kbRes.mode,
        llmUsed: true,
        modelId: genResult.modelId,
        precision: genResult.precision,
        tokensPerSec: genResult.tokensPerSec,
        latencyMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
      };
    } catch {
      // Smooth deterministic CPU Rack fallback if WebGPU generation interrupts or fails mid-turn
    }
  }

  const validated = buildDeterministicAction({
    query: params.query,
    ragCards,
    docAnswer: docRag.citations.length > 0 ? docRag.answer : undefined,
    docCitations: citationTags,
  });

  return {
    validated,
    ragHits: kbRes.hits,
    docCitations: docRag.citations,
    ragMode: kbRes.mode,
    llmUsed: false,
    latencyMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
  };
}

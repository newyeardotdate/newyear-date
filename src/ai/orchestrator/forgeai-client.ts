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
  deviceMemoryGb: number | null;
  recommendedTier: ForgeLlmTier | 'deterministic-fallback';
  reason: string;
}

export interface ForgeAiTurnResult {
  validated: ValidatedForgeAIResponse;
  ragHits: RagSearchHit[];
  docCitations: { docName: string; index: number; excerpt: string; score: number }[];
  ragMode: 'hybrid-vector' | 'bm25-minisearch';
  llmUsed: boolean;
  latencyMs: number;
}

let ragWorker: Worker | null = null;
let llmWorker: Worker | null = null;
let llmReadyTier: ForgeLlmTier | null = null;
let embeddingsActive = false;

export async function detectForgeAiCapabilities(): Promise<ForgeAiHardwareReport> {
  const mem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 0) || null
      : null;

  if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) {
    return {
      hasWebGpu: false,
      deviceMemoryGb: mem,
      recommendedTier: 'deterministic-fallback',
      reason: 'WebGPU unavailable: using fast local MiniSearch + BM25 hybrid RAG.',
    };
  }

  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      return {
        hasWebGpu: false,
        deviceMemoryGb: mem,
        recommendedTier: 'deterministic-fallback',
        reason: 'No active WebGPU GPU adapter found: running instant CPU hybrid RAG.',
      };
    }
    if (mem !== null && mem < 4) {
      return {
        hasWebGpu: true,
        deviceMemoryGb: mem,
        recommendedTier: 'lite',
        reason: `Low RAM (${mem} GB): Lite 0.5B WebGPU model or instant CPU RAG recommended.`,
      };
    }
    return {
      hasWebGpu: true,
      deviceMemoryGb: mem,
      recommendedTier: 'balanced',
      reason: 'WebGPU hardware ready for local Qwen 2.5 / Llama inference.',
    };
  } catch {
    return {
      hasWebGpu: false,
      deviceMemoryGb: mem,
      recommendedTier: 'deterministic-fallback',
      reason: 'WebGPU probe blocked: instant hybrid RAG stays active.',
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
      query: prompt,
      candidateSchemas: candidates,
    });
  });
}

export async function enableWebGpuLlm(
  tier: ForgeLlmTier,
  onProgress: (report: { progress: number; text: string }) => void,
): Promise<string> {
  if (!llmWorker) {
    llmWorker = new Worker(new URL('../workers/llm.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  const id = `llm-init-${Date.now()}`;
  return await new Promise<string>((resolve, reject) => {
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      if (data.type === 'progress') {
        onProgress({ progress: data.progress ?? 0, text: data.text || 'Loading model...' });
        return;
      }
      llmWorker?.removeEventListener('message', onMsg);
      if (data.ok) {
        llmReadyTier = tier;
        resolve(String(data.modelId || tier));
      } else {
        reject(new Error(data.error || 'WebGPU LLM load failed'));
      }
    };
    llmWorker!.addEventListener('message', onMsg);
    llmWorker!.postMessage({ id, type: 'init', tier });
  });
}

export async function unloadWebGpuLlm(): Promise<void> {
  if (!llmWorker) {
    llmReadyTier = null;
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
}

export async function askForgeAi(params: {
  query: string;
  documents: LocalRagDocument[];
  droppedExtensions: string[];
  onTokenStream?: (partialText: string) => void;
}): Promise<ForgeAiTurnResult> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  // 1. Run local Worker Hybrid RAG + dropped-document chunk retrieval in parallel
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

  // 2. Opt-in WebGPU LLM generation if loaded & ready
  if (llmWorker && llmReadyTier) {
    const id = `llm-gen-${Date.now()}`;
    try {
      const workspaceSummary =
        params.documents.length > 0
          ? params.documents.map((d) => `${d.name} (${d.text.slice(0, 140)}...)`).join('; ')
          : undefined;

      const rawText = await new Promise<string>((resolve, reject) => {
        const onMsg = (ev: MessageEvent) => {
          const data = ev.data;
          if (!data || data.id !== id) return;
          if (data.type === 'token') {
            params.onTokenStream?.(String(data.text || ''));
            return;
          }
          llmWorker?.removeEventListener('message', onMsg);
          if (data.ok) resolve(String(data.fullText || ''));
          else reject(new Error(data.error || 'Generation failed'));
        };
        llmWorker!.addEventListener('message', onMsg);
        llmWorker!.postMessage({
          id,
          type: 'generate',
          tier: llmReadyTier,
          query: params.query,
          ragCards,
          workspaceSummary,
        });
      });

      const validated = parseAndValidateLLMResponse(rawText, citationTags);
      return {
        validated,
        ragHits: kbRes.hits,
        docCitations: docRag.citations,
        ragMode: kbRes.mode,
        llmUsed: true,
        latencyMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
      };
    } catch {
      // Fall back smoothly to deterministic action router if GPU generation fails mid-turn
    }
  }

  // 3. Deterministic instant fallback (zero GPU / mobile friendly)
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

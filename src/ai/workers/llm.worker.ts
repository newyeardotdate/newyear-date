import type { ChatCompletionMessageParam, MLCEngineInterface } from '@mlc-ai/web-llm';
import type { KnowledgeCard } from '../knowledge/build-index';

export type ForgeLlmTier = 'lite' | 'balanced' | 'pro' | 'llama' | 'llama3b';

export interface ForgeModelTierSpec {
  id: string;
  f32Id: string;
  label: string;
  family: 'Qwen 2.5' | 'Llama 3.2';
  approxSize: string;
  minRamGb: number;
}

export const FORGE_MODEL_TIERS: Record<ForgeLlmTier, ForgeModelTierSpec> = {
  lite: {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
    label: 'Lite · Qwen 2.5 0.5B Quant (Fast / Low VRAM)',
    family: 'Qwen 2.5',
    approxSize: '~380 MB',
    minRamGb: 2,
  },
  balanced: {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
    label: 'Balanced · Qwen 2.5 1.5B Quant (Desktop)',
    family: 'Qwen 2.5',
    approxSize: '~950 MB',
    minRamGb: 4,
  },
  pro: {
    id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-3B-Instruct-q4f32_1-MLC',
    label: 'Pro · Qwen 2.5 3B Quant (High VRAM)',
    family: 'Qwen 2.5',
    approxSize: '~1.9 GB',
    minRamGb: 8,
  },
  llama: {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    f32Id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC',
    label: 'Llama 3.2 1B Instruct Quant',
    family: 'Llama 3.2',
    approxSize: '~720 MB',
    minRamGb: 4,
  },
  llama3b: {
    id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
    f32Id: 'Llama-3.2-3B-Instruct-q4f32_1-MLC',
    label: 'Llama 3.2 3B Instruct Quant (Workstation)',
    family: 'Llama 3.2',
    approxSize: '~1.9 GB',
    minRamGb: 8,
  },
};

export interface LlmWorkerRequest {
  id: string;
  type:
    | 'init'
    | 'generate'
    | 'vibe_workflow'
    | 'benchmark'
    | 'probe_cache'
    | 'purge_cache'
    | 'abort'
    | 'unload'
    | 'reset';
  tier?: ForgeLlmTier;
  preferF16?: boolean;
  query?: string;
  ragCards?: KnowledgeCard[];
  workspaceSummary?: string;
  candidateSchemas?: {
    id: string;
    name: string;
    acceptedInputs: string[];
    outputType: string;
    defaultParams: Record<string, unknown>;
  }[];
}

const SYSTEM_PROMPT = `You are NewYear AI, a 100% browser-local privacy-first utility assistant running on WebGPU with zero servers.
You route users to local tools, build multi-step pipelines, or write SQL / FFmpeg plans grounded ONLY in the retrieved KB cards provided below.

CRITICAL OUTPUT CONTRACT:
Reply with a single valid JSON object (no markdown outside JSON if avoidable):
{
  "explanation": "1-2 short helpful sentences explaining what you chose",
  "action": <one of the exact action objects below>
}

Allowed action objects:
1) {"type":"OPEN_TOOL","toolSlug":"<exact toolSlug>","prefillParams":{},"reason":"<short reason>"}
2) {"type":"BUILD_PIPELINE","recipeName":"<short name>","steps":[{"toolSlug":"<slug>","params":{}}],"shareHash":""}
3) {"type":"GENERATE_SQL","sqlQuery":"SELECT ...","targetTable":"dropped_table","explanation":"<why>"}
4) {"type":"GENERATE_FFMPEG_PLAN","operations":[{"op":"trim|crop|compress|extract_audio|gif_loop|burn_subtitles","args":{}}],"previewSummary":"<summary>"}
5) {"type":"ANSWER_ONLY","citations":["<toolSlug or doc id>"]}

Never invent external URLs or paid APIs.`;

let engine: MLCEngineInterface | null = null;
let loadedModelId: string | null = null;
let activePrecision: 'q4f16_1' | 'q4f32_1' = 'q4f16_1';
let conversationHistory: ChatCompletionMessageParam[] = [];

async function workerSupportsF16(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) return false;
    const adapter = await navigator.gpu.requestAdapter();
    return Boolean(adapter && adapter.features?.has('shader-f16'));
  } catch {
    return false;
  }
}

async function initEngine(
  tier: ForgeLlmTier,
  preferF16: boolean | undefined,
  onProgress: (report: { progress: number; text: string; loadedBytes: number }) => void,
): Promise<{ modelId: string; precision: 'q4f16_1' | 'q4f32_1' }> {
  const spec = FORGE_MODEL_TIERS[tier] ?? FORGE_MODEL_TIERS.lite;
  const f16Ok = typeof preferF16 === 'boolean' ? preferF16 : await workerSupportsF16();
  const primaryId = f16Ok ? spec.id : spec.f32Id;
  const primaryPrecision: 'q4f16_1' | 'q4f32_1' = f16Ok ? 'q4f16_1' : 'q4f32_1';

  if (engine && loadedModelId === primaryId) {
    return { modelId: primaryId, precision: activePrecision };
  }

  if (engine) {
    await engine.unload();
    engine = null;
    loadedModelId = null;
  }

  const webllm = await import('@mlc-ai/web-llm');
  const tryLoad = async (modelId: string, labelPrecision: 'q4f16_1' | 'q4f32_1') => {
    engine = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback: (report) => {
        onProgress({
          progress: report.progress ?? 0,
          text: report.text || `Charging WebGPU AI Capacitor (${labelPrecision})...`,
          loadedBytes: Math.round((report.progress ?? 0) * 100),
        });
      },
    });
    loadedModelId = modelId;
    activePrecision = labelPrecision;
    conversationHistory = [];
    return { modelId, precision: labelPrecision };
  };

  try {
    return await tryLoad(primaryId, primaryPrecision);
  } catch (err) {
    // Graceful precision downgrade when shader-f16 compilation fails on host driver
    if (f16Ok && spec.f32Id && spec.f32Id !== primaryId) {
      onProgress({
        progress: 0.05,
        text: 'GPU rejected FP16 shaders; switching Capacitor to verified q4f32_1 fallback...',
        loadedBytes: 5,
      });
      return await tryLoad(spec.f32Id, 'q4f32_1');
    }
    throw err;
  }
}

async function probeAllTiersCache(): Promise<Record<ForgeLlmTier, boolean>> {
  const webllm = await import('@mlc-ai/web-llm');
  const out = {} as Record<ForgeLlmTier, boolean>;
  const entries = Object.entries(FORGE_MODEL_TIERS) as [ForgeLlmTier, ForgeModelTierSpec][];
  await Promise.all(
    entries.map(async ([tier, spec]) => {
      try {
        const [hasF16, hasF32] = await Promise.all([
          webllm.hasModelInCache(spec.id),
          webllm.hasModelInCache(spec.f32Id),
        ]);
        out[tier] = Boolean(hasF16 || hasF32);
      } catch {
        out[tier] = false;
      }
    }),
  );
  return out;
}

if (typeof self !== 'undefined' && typeof (self as unknown as Worker).postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = async (event: MessageEvent<LlmWorkerRequest>) => {
    const msg = event.data;
    try {
      if (msg.type === 'init') {
        const res = await initEngine(msg.tier || 'lite', msg.preferF16, (report) => {
          self.postMessage({ id: msg.id, type: 'progress', ...report });
        });
        self.postMessage({ id: msg.id, ok: true, modelId: res.modelId, precision: res.precision });
      } else if (msg.type === 'probe_cache') {
        const cachedTiers = await probeAllTiersCache();
        self.postMessage({
          id: msg.id,
          ok: true,
          cachedTiers,
          loadedModelId,
          precision: activePrecision,
        });
      } else if (msg.type === 'benchmark') {
        if (!engine) {
          await initEngine(msg.tier || 'lite', msg.preferF16, (report) => {
            self.postMessage({ id: msg.id, type: 'progress', ...report });
          });
        }
        const t0 = performance.now();
        let firstTokenMs = 0;
        let tokenCount = 0;
        const stream = await engine!.chat.completions.create({
          messages: [
            { role: 'system', content: 'Respond with one concise sentence.' },
            { role: 'user', content: 'Confirm local WebGPU quant inference readiness.' },
          ],
          stream: true,
          temperature: 0,
          max_tokens: 24,
        });
        let sampleText = '';
        for await (const part of stream) {
          const delta = part.choices?.[0]?.delta?.content || '';
          if (delta) {
            if (tokenCount === 0) firstTokenMs = Math.round(performance.now() - t0);
            tokenCount += 1;
            sampleText += delta;
          }
        }
        const totalMs = Math.max(1, Math.round(performance.now() - t0));
        const decodeSec = Math.max(0.05, (totalMs - firstTokenMs) / 1000);
        const tokensPerSec = Number((tokenCount / decodeSec).toFixed(1));
        self.postMessage({
          id: msg.id,
          ok: true,
          modelId: loadedModelId,
          precision: activePrecision,
          firstTokenMs,
          totalMs,
          tokenCount,
          tokensPerSec,
          sampleText: sampleText.trim(),
        });
      } else if (msg.type === 'generate') {
        if (!engine) {
          await initEngine(msg.tier || 'lite', msg.preferF16, (report) => {
            self.postMessage({ id: msg.id, type: 'progress', ...report });
          });
        }
        const ragContext = (msg.ragCards || [])
          .slice(0, 5)
          .map(
            (c) =>
              `- toolSlug: "${c.toolSlug}" | title: "${c.title}" | info: ${c.content.slice(0, 220)}`,
          )
          .join('\n');

        const userPrompt = [
          msg.workspaceSummary ? `Workspace files: ${msg.workspaceSummary}` : '',
          `Retrieved Local KB Tools:\n${ragContext}`,
          `User Request: ${msg.query || ''}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const historyWindow = conversationHistory.slice(-6);
        const messages: ChatCompletionMessageParam[] = [
          { role: 'system', content: SYSTEM_PROMPT },
          ...historyWindow,
          { role: 'user', content: userPrompt },
        ];

        const t0 = performance.now();
        let firstTokenMs = 0;
        let tokenCount = 0;

        const chunks = await engine!.chat.completions.create({
          messages,
          stream: true,
          temperature: 0.2,
          max_tokens: 420,
        });

        let fullText = '';
        for await (const part of chunks) {
          const delta = part.choices?.[0]?.delta?.content || '';
          if (delta) {
            if (tokenCount === 0) firstTokenMs = performance.now() - t0;
            tokenCount += 1;
            fullText += delta;
            const elapsedSec = Math.max(0.05, (performance.now() - t0) / 1000);
            self.postMessage({
              id: msg.id,
              type: 'token',
              delta,
              text: fullText,
              tokenCount,
              tokensPerSec: Number((tokenCount / elapsedSec).toFixed(1)),
            });
          }
        }

        const totalSec = Math.max(0.05, (performance.now() - t0 - firstTokenMs) / 1000);
        const tokensPerSec = Number((tokenCount / totalSec).toFixed(1));
        conversationHistory.push(
          { role: 'user', content: msg.query || '' },
          { role: 'assistant', content: fullText },
        );
        self.postMessage({
          id: msg.id,
          ok: true,
          fullText,
          modelId: loadedModelId,
          precision: activePrecision,
          tokenCount,
          tokensPerSec,
        });
      } else if (msg.type === 'vibe_workflow') {
        if (!engine) {
          await initEngine(msg.tier || 'lite', msg.preferF16, (report) => {
            self.postMessage({ id: msg.id, type: 'progress', ...report });
          });
        }
        const candidatesText = (msg.candidateSchemas || [])
          .slice(0, 12)
          .map(
            (c) =>
              `- toolId: "${c.id}" | name: "${c.name}" | accepts: [${c.acceptedInputs.join(',')}] -> outputs: "${c.outputType}" | params: ${JSON.stringify(c.defaultParams)}`,
          )
          .join('\n');

        const vibeMessages: ChatCompletionMessageParam[] = [
          {
            role: 'system',
            content:
              'Return ONLY a single valid JSON object matching {"dashboardTitle":"<2-6 words>","steps":[{"toolId":"<exact candidate toolId>","label":"<short label>","params":{}}]}. Use 2 to 6 steps in logical processing order. Never invent toolIds outside the candidate list.',
          },
          {
            role: 'user',
            content: `Candidate Tools:\n${candidatesText}\n\nUser Prompt: ${msg.query || ''}`,
          },
        ];

        const reply = await engine!.chat.completions.create({
          messages: vibeMessages,
          stream: false,
          temperature: 0.1,
          max_tokens: 420,
        });
        const fullText = reply.choices?.[0]?.message?.content || '';
        self.postMessage({ id: msg.id, ok: true, fullText, modelId: loadedModelId, precision: activePrecision });
      } else if (msg.type === 'abort') {
        engine?.interruptGenerate();
        self.postMessage({ id: msg.id, ok: true });
      } else if (msg.type === 'reset') {
        conversationHistory = [];
        await engine?.resetChat();
        self.postMessage({ id: msg.id, ok: true });
      } else if (msg.type === 'unload') {
        if (engine) {
          await engine.unload();
          engine = null;
          loadedModelId = null;
          conversationHistory = [];
        }
        self.postMessage({ id: msg.id, ok: true });
      } else if (msg.type === 'purge_cache') {
        const tier = msg.tier || 'lite';
        const spec = FORGE_MODEL_TIERS[tier];
        if (engine && (loadedModelId === spec.id || loadedModelId === spec.f32Id)) {
          await engine.unload();
          engine = null;
          loadedModelId = null;
          conversationHistory = [];
        }
        const webllm = await import('@mlc-ai/web-llm');
        await Promise.allSettled([
          webllm.deleteModelAllInfoInCache(spec.id),
          webllm.deleteModelAllInfoInCache(spec.f32Id),
        ]);
        const cachedTiers = await probeAllTiersCache();
        self.postMessage({ id: msg.id, ok: true, cachedTiers });
      }
    } catch (err) {
      self.postMessage({
        id: msg.id,
        ok: false,
        error: err instanceof Error ? err.message : 'Local WebLLM worker error',
      });
    }
  };
}

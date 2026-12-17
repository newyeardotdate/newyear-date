import type { ChatCompletionMessageParam, MLCEngineInterface } from '@mlc-ai/web-llm';
import type { KnowledgeCard } from '../knowledge/build-index';

export type ForgeLlmTier = 'lite' | 'balanced' | 'llama';

export const FORGE_MODEL_TIERS: Record<
  ForgeLlmTier,
  { id: string; label: string; approxSize: string }
> = {
  lite: {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    label: 'Lite · Qwen 2.5 0.5B (Fast / Low VRAM)',
    approxSize: '~380 MB cached in browser',
  },
  balanced: {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Balanced · Qwen 2.5 1.5B (Desktop)',
    approxSize: '~950 MB cached in browser',
  },
  llama: {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    label: 'Llama 3.2 1B Instruct',
    approxSize: '~720 MB cached in browser',
  },
};

export interface LlmWorkerRequest {
  id: string;
  type: 'init' | 'generate' | 'vibe_workflow' | 'abort' | 'unload' | 'reset';
  tier?: ForgeLlmTier;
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

const SYSTEM_PROMPT = `You are ForgeAI, a 100% browser-local privacy-first utility assistant running on WebGPU with zero servers.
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
let conversationHistory: ChatCompletionMessageParam[] = [];

async function initEngine(
  tier: ForgeLlmTier,
  onProgress: (report: { progress: number; text: string; loadedBytes: number }) => void,
): Promise<string> {
  const targetId = FORGE_MODEL_TIERS[tier].id;
  if (engine && loadedModelId === targetId) return targetId;

  if (engine) {
    await engine.unload();
    engine = null;
    loadedModelId = null;
  }

  const webllm = await import('@mlc-ai/web-llm');
  engine = await webllm.CreateMLCEngine(targetId, {
    initProgressCallback: (report) => {
      onProgress({
        progress: report.progress ?? 0,
        text: report.text || 'Loading WebGPU shards...',
        loadedBytes: Math.round((report.progress ?? 0) * 100),
      });
    },
  });
  loadedModelId = targetId;
  conversationHistory = [];
  return targetId;
}

if (typeof self !== 'undefined' && typeof (self as unknown as Worker).postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = async (event: MessageEvent<LlmWorkerRequest>) => {
    const msg = event.data;
    try {
      if (msg.type === 'init') {
        const modelId = await initEngine(msg.tier || 'lite', (report) => {
          self.postMessage({ id: msg.id, type: 'progress', ...report });
        });
        self.postMessage({ id: msg.id, ok: true, modelId });
      } else if (msg.type === 'generate') {
        if (!engine) {
          await initEngine(msg.tier || 'lite', (report) => {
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

        // Keep up to 6 turns for fast WebLLM KV-cache reuse
        const historyWindow = conversationHistory.slice(-6);
        const messages: ChatCompletionMessageParam[] = [
          { role: 'system', content: SYSTEM_PROMPT },
          ...historyWindow,
          { role: 'user', content: userPrompt },
        ];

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
            fullText += delta;
            self.postMessage({ id: msg.id, type: 'token', delta, text: fullText });
          }
        }

        conversationHistory.push(
          { role: 'user', content: msg.query || '' },
          { role: 'assistant', content: fullText },
        );
        self.postMessage({ id: msg.id, ok: true, fullText, modelId: loadedModelId });
      } else if (msg.type === 'vibe_workflow') {
        if (!engine) {
          await initEngine(msg.tier || 'lite', (report) => {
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
        self.postMessage({ id: msg.id, ok: true, fullText, modelId: loadedModelId });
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

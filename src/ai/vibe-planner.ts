import MiniSearch from 'minisearch';
import { z } from 'zod';
import { TOOLS_MANIFEST, getToolById } from '../registry/tools.manifest';
import { stripUnsafeKeys } from '../utils/sanitize';
import {
  MAX_VIBE_STEPS,
  clampToolParams,
  getAllToolPortSpecs,
  getToolPortSpec,
  resolvePipelineBridges,
  type RawPipelineStep,
  type ResolvedPipelineStep,
  type ToolPortSpec,
} from './tool-ports';

export interface VibeCandidateSchema {
  id: string;
  name: string;
  category: string;
  tagline: string;
  acceptedInputs: string[];
  outputType: string;
  defaultParams: Record<string, string | number | boolean>;
  paramBounds: ToolPortSpec['paramBounds'];
}

export interface VibeDashboardPlan {
  id: string;
  title: string;
  prompt: string;
  steps: ResolvedPipelineStep[];
  engineMode: 'local-webgpu-llm' | 'deterministic-cpu';
  latencyMs: number;
  createdAt: number;
  updatedAt: number;
}

export const VibePlanLlmSchema = z.object({
  dashboardTitle: z.string().min(2).max(80),
  steps: z
    .array(
      z.object({
        toolId: z.string().min(1).max(80),
        label: z.string().min(1).max(64).optional(),
        params: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(MAX_VIBE_STEPS),
});

export const VibeDashboardExportSchema = z.object({
  format: z.literal('newyear.date.dashboard'),
  version: z.literal(1),
  title: z.string().min(1).max(100),
  prompt: z.string().max(600).default(''),
  steps: z
    .array(
      z.object({
        toolId: z.string().min(1).max(80),
        label: z.string().max(80).optional(),
        params: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(MAX_VIBE_STEPS),
});

let cachedMiniSearch: MiniSearch<{
  id: string;
  name: string;
  tagline: string;
  category: string;
  synonyms: string;
  accepted: string;
  output: string;
}> | null = null;

function getSearchIndex() {
  if (cachedMiniSearch) return cachedMiniSearch;
  const idx = new MiniSearch<{
    id: string;
    name: string;
    tagline: string;
    category: string;
    synonyms: string;
    accepted: string;
    output: string;
  }>({
    fields: ['name', 'id', 'tagline', 'synonyms', 'category', 'accepted', 'output'],
    storeFields: ['id'],
    searchOptions: {
      boost: { name: 3.4, id: 2.8, synonyms: 2.4, tagline: 1.8, category: 1.2 },
      prefix: true,
      fuzzy: 0.2,
    },
  });

  idx.addAll(
    TOOLS_MANIFEST.map((tool) => {
      const port = getToolPortSpec(tool.id);
      return {
        id: tool.id,
        name: tool.name,
        tagline: tool.tagline,
        category: tool.intentCategory,
        synonyms: tool.synonyms.join(' '),
        accepted: (port?.acceptedInputs ?? []).join(' '),
        output: port?.outputType ?? '',
      };
    }),
  );
  cachedMiniSearch = idx;
  return idx;
}

/**
 * Stage 1: Fast Candidate Retrieval (<15ms) across all 600+ tool port schemas.
 */
export function retrieveVibeCandidates(prompt: string, limit = 12): VibeCandidateSchema[] {
  const clean = prompt.trim();
  if (!clean) {
    return getAllToolPortSpecs()
      .slice(0, limit)
      .map((port) => {
        const meta = getToolById(port.id);
        return {
          id: port.id,
          name: port.name,
          category: port.category,
          tagline: meta?.tagline ?? '',
          acceptedInputs: port.acceptedInputs,
          outputType: port.outputType,
          defaultParams: port.defaultParams,
          paramBounds: port.paramBounds,
        };
      });
  }

  const index = getSearchIndex();
  const hits = index.search(clean).slice(0, Math.max(limit * 2, 16));
  const seen = new Set<string>();
  const out: VibeCandidateSchema[] = [];

  for (const hit of hits) {
    const id = String(hit.id);
    if (seen.has(id)) continue;
    const port = getToolPortSpec(id);
    const meta = getToolById(id);
    if (!port || !meta) continue;
    seen.add(id);
    out.push({
      id: port.id,
      name: port.name,
      category: port.category,
      tagline: meta.tagline,
      acceptedInputs: port.acceptedInputs,
      outputType: port.outputType,
      defaultParams: port.defaultParams,
      paramBounds: port.paramBounds,
    });
    if (out.length >= limit) break;
  }

  return out;
}

function extractInlineParams(clause: string): Record<string, unknown> {
  const lower = clause.toLowerCase();
  const params: Record<string, unknown> = {};

  const kbMatch = lower.match(/(?:under|below|<|max|target)\s*(\d{2,5})\s*kb/);
  if (kbMatch) {
    const kb = Number(kbMatch[1]);
    params.targetSizeKb = kb;
    params.quality = kb <= 200 ? 58 : kb <= 500 ? 72 : 82;
  } else {
    const mbMatch = lower.match(/(?:under|below|<|max)\s*(\d{1,3})\s*mb/);
    if (mbMatch) {
      params.targetSizeKb = Number(mbMatch[1]) * 1024;
    }
  }

  const qualityMatch = lower.match(/quality\s*(\d{2,3})/);
  if (qualityMatch) params.quality = Number(qualityMatch[1]);

  if (/\b(?:jpg|jpeg)\b/.test(lower)) params.format = 'jpeg';
  else if (/\bpng\b/.test(lower)) params.format = 'png';
  else if (/\bwebp\b/.test(lower)) params.format = 'webp';

  const widthMatch = lower.match(/(?:width|resize(?:\s+to)?)\s*(\d{3,4})/);
  if (widthMatch) params.maxWidth = Number(widthMatch[1]);

  const degMatch = lower.match(/\b(90|180|270)\s*(?:deg|degree|degrees)?\b/);
  if (degMatch) params.rotation = Number(degMatch[1]);

  return params;
}

interface ClauseContext {
  domain: 'pdf' | 'image' | 'csv' | 'json' | 'video' | 'audio' | 'text' | 'unknown';
}

function detectPromptDomain(prompt: string): ClauseContext['domain'] {
  const q = prompt.toLowerCase();
  if (/\b(video|mp4|mov|webm|clip|mkv)\b/.test(q)) return 'video';
  if (/\b(audio|mp3|wav|soundtrack)\b/.test(q)) return 'audio';
  if (/\b(csv|spreadsheet|excel|table)\b/.test(q)) return 'csv';
  if (/\b(pdf|contract|document|invoice|resume)\b/.test(q)) return 'pdf';
  if (/\b(heic|iphone|photo|image|jpg|jpeg|png|webp|exif|gps)\b/.test(q)) return 'image';
  if (/\b(json|yaml|jwt|regex|code)\b/.test(q)) return 'json';
  return 'unknown';
}

function mapClauseToTool(
  clause: string,
  fullPromptLower: string,
  ctx: ClauseContext,
): RawPipelineStep | null {
  const c = clause.toLowerCase().trim();
  if (!c) return null;
  const params = extractInlineParams(c);

  // Privacy / EXIF / GPS strip
  if (/(strip|remove|scrub|clean|wipe).*(gps|exif|metadata|location)/.test(c)) {
    if (ctx.domain === 'pdf' && !/(photo|image|jpg|png|heic|gps)/.test(c)) {
      return { toolId: 'pdf-remove-metadata', label: 'Strip PDF Metadata', params };
    }
    return { toolId: 'remove-metadata', label: 'Strip GPS & EXIF', params: { format: 'jpeg', ...params } };
  }

  // HEIC / iPhone photo conversion
  if (/(iphone|heic)/.test(c) || (/(convert|turn|export).*(jpg|jpeg)/.test(c) && /iphone|heic/.test(fullPromptLower))) {
    return { toolId: 'heic-to-jpg', label: 'Convert HEIC to JPG', params: { format: 'jpeg', ...params } };
  }
  if (/(convert|save|export|turn).*\b(jpg|jpeg|png|webp)\b/.test(c)) {
    if (/\bpng\b/.test(c)) return { toolId: 'image-convert', label: 'Convert to PNG', params: { format: 'png', ...params } };
    if (/\bwebp\b/.test(c)) return { toolId: 'image-convert', label: 'Convert to WebP', params: { format: 'webp', ...params } };
    return { toolId: 'image-convert', label: 'Convert to JPG', params: { format: 'jpeg', ...params } };
  }

  // PDF operations
  if (/(merge|combine|join).*pdf/.test(c) || c === 'merge pdf') {
    return { toolId: 'pdf-merge', label: 'Merge PDFs', params };
  }
  if (/(images?|photos?|pictures?).*to.*pdf/.test(c)) {
    return { toolId: 'images-to-pdf', label: 'Images to PDF', params };
  }
  if (/redact.*pdf|black\s*out.*pdf/.test(c)) {
    return { toolId: 'pdf-redact', label: 'Redact PDF', params };
  }
  if (/watermark.*pdf/.test(c)) {
    return { toolId: 'pdf-watermark', label: 'Watermark PDF', params };
  }
  if (/split.*pdf|extract.*page/.test(c)) {
    return { toolId: 'pdf-split', label: 'Split PDF Pages', params };
  }
  if (/rotate.*pdf/.test(c)) {
    return { toolId: 'pdf-rotate', label: 'Rotate PDF', params };
  }
  if (/(compress|shrink|reduce|optimize).*pdf|under\s*200\s*kb/.test(c)) {
    return { toolId: 'pdf-compress', label: 'Compress PDF', params };
  }

  // Video & Audio workflows
  if (/(extract|pull|rip|export|separate).*audio|to\s*mp3|to\s*wav/.test(c)) {
    ctx.domain = 'audio';
    return { toolId: 'extract-audio', label: 'Extract Audio Track', params };
  }
  if (/(compress|shrink|reduce|optimize).*video/.test(c) || (ctx.domain === 'video' && /(compress|shrink|reduce)/.test(c))) {
    return { toolId: 'video-compress', label: 'Compress Video', params };
  }

  // CSV / Data / JSON workflows
  if (/(clean|dedupe|deduplicate|trim|fix).*csv/.test(c) || (ctx.domain === 'csv' && /clean/.test(c))) {
    return { toolId: 'csv-cleaner', label: 'Clean CSV Rows', params };
  }
  if (/(export|convert|to|turn).*json/.test(c)) {
    if (ctx.domain === 'csv' || /csv/.test(fullPromptLower)) {
      return { toolId: 'csv-to-json', label: 'Export CSV to JSON', params };
    }
    return { toolId: 'json-formatter', label: 'Format JSON', params };
  }
  if (/(format|pretty|prettify|validate).*json/.test(c)) {
    return { toolId: 'json-formatter', label: 'Format JSON', params };
  }
  if (/minify.*json/.test(c)) {
    return { toolId: 'json-minifier', label: 'Minify JSON', params };
  }

  // Image background / resize / crop / compress
  if (/remove.*background|transparent.*background/.test(c)) {
    return { toolId: 'webgpu-bg-remover', label: 'Remove Background', params };
  }
  if (/resize/.test(c)) {
    return { toolId: 'image-resize', label: 'Resize Image', params };
  }
  if (/(compress|shrink|optimize|under\s*\d+\s*kb)/.test(c)) {
    if (ctx.domain === 'pdf') return { toolId: 'pdf-compress', label: 'Compress PDF', params };
    if (ctx.domain === 'video') return { toolId: 'video-compress', label: 'Compress Video', params };
    return { toolId: 'image-compress', label: 'Compress Image', params: { format: 'jpeg', ...params } };
  }

  // Packaging & Encryption
  if (/\bzip\b|bundle|archive/.test(c)) {
    return { toolId: 'zip-create', label: 'Bundle as ZIP', params };
  }
  if (/encrypt|password|lock/.test(c)) {
    return { toolId: 'encrypt-file', label: 'Lock File (AES-256)', params };
  }

  // MiniSearch fallback on the clause itself
  const clauseHits = retrieveVibeCandidates(c, 3);
  if (clauseHits[0]) {
    return { toolId: clauseHits[0].id, label: clauseHits[0].name, params };
  }
  return null;
}

function buildHumanDashboardTitle(prompt: string, steps: ResolvedPipelineStep[]): string {
  const clean = prompt.trim();
  if (clean.length > 0 && clean.length <= 44) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  if (steps.length >= 2) {
    return `${steps[0].label} to ${steps[steps.length - 1].label}`.slice(0, 64);
  }
  return steps[0]?.label ? `${steps[0].label} Dashboard` : 'Custom Vibe Workflow';
}

/**
 * Deterministic instant Stage-2 sequencer (zero LLM weights required).
 */
export function synthesizeDeterministicVibePlan(
  prompt: string,
  candidates: VibeCandidateSchema[],
): { dashboardTitle: string; rawSteps: RawPipelineStep[] } {
  const lower = prompt.toLowerCase();
  const ctx: ClauseContext = { domain: detectPromptDomain(prompt) };

  // Split natural instructions cleanly while preserving phrase meaning
  const clauses = prompt
    .split(/\s*(?:,|;|->|=>|\band then\b|\bthen\b|\bplus\b|\band\b|&)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const rawSteps: RawPipelineStep[] = [];
  for (const clause of clauses) {
    const mapped = mapClauseToTool(clause, lower, ctx);
    if (!mapped) continue;
    // Avoid immediate duplicate tool in adjacent steps
    if (rawSteps[rawSteps.length - 1]?.toolId === mapped.toolId) continue;
    rawSteps.push(mapped);
    if (rawSteps.length >= MAX_VIBE_STEPS) break;
  }

  // If user dropped both PDF & Image concepts together (e.g. "convert iphone photo and merge into pdf")
  if (rawSteps.length === 0 && candidates.length > 0) {
    for (const c of candidates.slice(0, 2)) {
      rawSteps.push({ toolId: c.id, label: c.name, params: c.defaultParams });
    }
  }

  // Special case: if user explicitly wrote a heic-to-jpg -> pdf-merge style chain without converter,
  // resolvePipelineBridges will automatically inject bridges. If clause mentions "convert to jpg" + "iphone photo"
  // separately (`remove-metadata` then `heic-to-jpg`), keep logical photo order cleanly.
  const title = buildHumanDashboardTitle(prompt, resolvePipelineBridges(rawSteps));
  return { dashboardTitle: title, rawSteps };
}

function extractFirstJsonObject(text: string): unknown | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * Stage 1 + Stage 2 Hybrid Vibe Orchestrator (`planVibeWorkflow`).
 * Uses local WebGPU LLM when loaded/provided, or deterministic CPU synthesis in <15ms.
 */
export async function planVibeWorkflow(
  prompt: string,
  options?: {
    llmSynthesizer?: (prompt: string, candidates: VibeCandidateSchema[]) => Promise<string | null>;
  },
): Promise<VibeDashboardPlan> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const candidates = retrieveVibeCandidates(prompt, 12);
  let rawSteps: RawPipelineStep[] = [];
  let title = '';
  let engineMode: VibeDashboardPlan['engineMode'] = 'deterministic-cpu';

  if (options?.llmSynthesizer) {
    try {
      const llmRaw = await options.llmSynthesizer(prompt, candidates);
      if (llmRaw) {
        const parsedJson = extractFirstJsonObject(llmRaw);
        const validated = VibePlanLlmSchema.safeParse(parsedJson);
        if (validated.success) {
          const filtered = validated.data.steps.filter((s) => Boolean(getToolById(s.toolId)));
          if (filtered.length > 0) {
            rawSteps = filtered;
            title = validated.data.dashboardTitle;
            engineMode = 'local-webgpu-llm';
          }
        }
      }
    } catch {
      // Fall through cleanly to deterministic CPU sequencer
    }
  }

  if (rawSteps.length === 0) {
    const det = synthesizeDeterministicVibePlan(prompt, candidates);
    rawSteps = det.rawSteps;
    title = det.dashboardTitle;
    engineMode = 'deterministic-cpu';
  }

  const resolved = resolvePipelineBridges(rawSteps);
  const latencyMs = Math.max(
    1,
    Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
  );
  const now = Date.now();

  return {
    id: `vibe-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: title || buildHumanDashboardTitle(prompt, resolved),
    prompt: prompt.trim(),
    steps: resolved,
    engineMode,
    latencyMs,
    createdAt: now,
    updatedAt: now,
  };
}

function encodeUtf8Base64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeUtf8Base64Url(hashPayload: string): string {
  const b64 = hashPayload.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Stateless URL hash encoder (`#r=<compressed-base64url>`).
 */
export function encodeVibeShareHash(plan: {
  title: string;
  prompt: string;
  steps: { toolId: string; params: Record<string, string | number | boolean> }[];
}): string {
  const payload = {
    v: 2,
    title: plan.title.slice(0, 80),
    prompt: plan.prompt.slice(0, 320),
    steps: plan.steps.slice(0, MAX_VIBE_STEPS).map((s) => ({
      t: s.toolId,
      p: clampToolParams(s.toolId, s.params),
    })),
  };
  return `#r=${encodeUtf8Base64Url(JSON.stringify(payload))}`;
}

/**
 * Stateless URL hash decoder supporting both v2 Vibe Dashboards & legacy array #r= links.
 */
export function decodeVibeShareHash(hashString: string): VibeDashboardPlan | null {
  const clean = hashString.trim();
  const rawEncoded = clean.startsWith('#r=')
    ? clean.slice(3)
    : clean.startsWith('#cfg=')
      ? clean.slice(5)
      : clean.startsWith('r=')
        ? clean.slice(2)
        : '';
  if (!rawEncoded || rawEncoded.length > 16_384) return null;

  try {
    const parsed = stripUnsafeKeys(JSON.parse(decodeUtf8Base64Url(rawEncoded)) as unknown);
    const now = Date.now();

    if (Array.isArray(parsed)) {
      const steps = resolvePipelineBridges(
        parsed
          .filter((item): item is { t: string; p?: Record<string, unknown> } => Boolean(item && typeof item.t === 'string'))
          .map((item) => ({ toolId: item.t, params: item.p })),
      );
      if (steps.length === 0) return null;
      return {
        id: `shared-${now}`,
        title: buildHumanDashboardTitle('', steps),
        prompt: '',
        steps,
        engineMode: 'deterministic-cpu',
        latencyMs: 1,
        createdAt: now,
        updatedAt: now,
      };
    }

    if (parsed && typeof parsed === 'object') {
      const obj = parsed as {
        title?: unknown;
        prompt?: unknown;
        steps?: Array<{ t?: unknown; p?: unknown }>;
      };
      if (!Array.isArray(obj.steps)) return null;
      const steps = resolvePipelineBridges(
        obj.steps
          .filter((item): item is { t: string; p?: Record<string, unknown> } => Boolean(item && typeof item.t === 'string'))
          .map((item) => ({ toolId: item.t, params: typeof item.p === 'object' && item.p ? (item.p as Record<string, unknown>) : {} })),
      );
      if (steps.length === 0) return null;
      const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 80) : buildHumanDashboardTitle('', steps);
      const prompt = typeof obj.prompt === 'string' ? obj.prompt.slice(0, 600) : '';
      return {
        id: `shared-${now}`,
        title,
        prompt,
        steps,
        engineMode: 'deterministic-cpu',
        latencyMs: 1,
        createdAt: now,
        updatedAt: now,
      };
    }
  } catch {
    return null;
  }

  return null;
}

export function serializeDashboardJson(plan: VibeDashboardPlan): string {
  return JSON.stringify(
    {
      format: 'newyear.date.dashboard',
      version: 1,
      title: plan.title,
      prompt: plan.prompt,
      steps: plan.steps.map((s) => ({
        toolId: s.toolId,
        label: s.label,
        params: s.params,
      })),
    },
    null,
    2,
  );
}

export function parseDashboardJson(rawJson: string): VibeDashboardPlan | null {
  if (!rawJson || rawJson.length > 256_000) return null;
  try {
    const parsed = stripUnsafeKeys(JSON.parse(rawJson));
    const validated = VibeDashboardExportSchema.safeParse(parsed);
    if (!validated.success) return null;
    const steps = resolvePipelineBridges(validated.data.steps);
    if (steps.length === 0) return null;
    const now = Date.now();
    return {
      id: `imported-${now}`,
      title: validated.data.title,
      prompt: validated.data.prompt,
      steps,
      engineMode: 'deterministic-cpu',
      latencyMs: 1,
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}

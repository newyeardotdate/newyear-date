import { z } from 'zod';
import type { KnowledgeCard } from '../knowledge/build-index';
import { stripUnsafeKeys } from '../../utils/sanitize';

export type ForgeAIAction =
  | {
      type: 'OPEN_TOOL';
      toolSlug: string;
      prefillParams?: Record<string, unknown>;
      reason: string;
    }
  | {
      type: 'BUILD_PIPELINE';
      recipeName: string;
      steps: Array<{
        toolSlug: string;
        params: Record<string, unknown>;
      }>;
      shareHash: string;
    }
  | {
      type: 'GENERATE_SQL';
      sqlQuery: string;
      targetTable: string;
      explanation: string;
    }
  | {
      type: 'GENERATE_FFMPEG_PLAN';
      operations: Array<{
        op: 'trim' | 'crop' | 'compress' | 'extract_audio' | 'gif_loop' | 'burn_subtitles';
        args: Record<string, string | number>;
      }>;
      previewSummary: string;
    }
  | {
      type: 'ANSWER_ONLY';
      citations: string[];
    };

export const OpenToolActionSchema = z.object({
  type: z.literal('OPEN_TOOL'),
  toolSlug: z.string().min(1),
  prefillParams: z.record(z.string(), z.unknown()).optional(),
  reason: z.string().min(1),
});

export const BuildPipelineActionSchema = z.object({
  type: z.literal('BUILD_PIPELINE'),
  recipeName: z.string().min(1),
  steps: z
    .array(
      z.object({
        toolSlug: z.string().min(1),
        params: z.record(z.string(), z.unknown()).default({}),
      }),
    )
    .min(1)
    .max(8),
  shareHash: z.string().default(''),
});

export const GenerateSqlActionSchema = z.object({
  type: z.literal('GENERATE_SQL'),
  sqlQuery: z.string().min(1),
  targetTable: z.string().min(1),
  explanation: z.string().min(1),
});

export const GenerateFfmpegPlanActionSchema = z.object({
  type: z.literal('GENERATE_FFMPEG_PLAN'),
  operations: z
    .array(
      z.object({
        op: z.enum(['trim', 'crop', 'compress', 'extract_audio', 'gif_loop', 'burn_subtitles']),
        args: z.record(z.string(), z.union([z.string(), z.number()])),
      }),
    )
    .min(1),
  previewSummary: z.string().min(1),
});

export const AnswerOnlyActionSchema = z.object({
  type: z.literal('ANSWER_ONLY'),
  citations: z.array(z.string()).default([]),
});

export const ForgeAIActionSchema = z.discriminatedUnion('type', [
  OpenToolActionSchema,
  BuildPipelineActionSchema,
  GenerateSqlActionSchema,
  GenerateFfmpegPlanActionSchema,
  AnswerOnlyActionSchema,
]);

export const ForgeAIResponseEnvelopeSchema = z.object({
  explanation: z.string().min(1),
  action: ForgeAIActionSchema,
});

export interface ValidatedForgeAIResponse {
  explanation: string;
  action: ForgeAIAction;
  validatedByZod: boolean;
}

export function encodeRecipeShareHash(
  steps: Array<{ toolSlug: string; params?: Record<string, unknown> }>,
): string {
  const compact = steps.map((s) => ({ t: s.toolSlug, p: s.params ?? {} }));
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#r=${b64}`;
}

export function decodeRecipeShareHash(
  rawHash: string,
): Array<{ t: string; p: Record<string, string | number | boolean> }> {
  const prefix = rawHash.startsWith('#r=') ? 3 : rawHash.startsWith('#cfg=') ? 5 : 0;
  if (!prefix) return [];
  try {
    const rawSlice = rawHash.slice(prefix);
    if (!rawSlice || rawSlice.length > 16_384) return [];
    const normalized = rawSlice.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const bin = atob(normalized + pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const decoded = stripUnsafeKeys(JSON.parse(new TextDecoder().decode(bytes)));
    if (!Array.isArray(decoded)) return [];
    return decoded
      .filter((step) => step && typeof step.t === 'string')
      .map((step) => ({
        t: step.t as string,
        p: typeof step.p === 'object' && step.p ? step.p : {},
      }));
  } catch {
    return [];
  }
}

export function parseAndValidateLLMResponse(
  rawText: string,
  fallbackCitations: string[] = [],
): ValidatedForgeAIResponse {
  const cleanedText = rawText.trim();
  const fencedMatch = cleanedText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const jsonCandidate = fencedMatch ? fencedMatch[1] : extractFirstJsonObject(cleanedText);

  if (jsonCandidate) {
    try {
      const parsed = stripUnsafeKeys(JSON.parse(jsonCandidate));
      // Accept either { explanation, action } envelope or bare ForgeAIAction object
      const envTry = ForgeAIResponseEnvelopeSchema.safeParse(parsed);
      if (envTry.success) {
        const action = hydrateShareHashIfNeeded(envTry.data.action);
        return { explanation: envTry.data.explanation, action, validatedByZod: true };
      }

      const bareTry = ForgeAIActionSchema.safeParse(parsed);
      if (bareTry.success) {
        const action = hydrateShareHashIfNeeded(bareTry.data);
        const explanation =
          cleanedText.replace(/```[\s\S]*?```/g, '').trim() ||
          'Ready to run this locally on your device.';
        return { explanation, action, validatedByZod: true };
      }
    } catch {
      // Fall through to structured safe fallback
    }
  }

  return {
    explanation: cleanedText || 'Grounded from your local NewYear AI index.',
    action: {
      type: 'ANSWER_ONLY',
      citations: fallbackCitations,
    },
    validatedByZod: false,
  };
}

function hydrateShareHashIfNeeded(action: ForgeAIAction): ForgeAIAction {
  if (action.type === 'BUILD_PIPELINE') {
    const shareHash = action.shareHash?.startsWith('#r=')
      ? action.shareHash
      : encodeRecipeShareHash(action.steps);
    return { ...action, shareHash };
  }
  return action;
}

function extractFirstJsonObject(text: string): string | null {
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
    if (!inString) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Instant zero-GPU deterministic fallback when WebGPU is unavailable or disabled.
 */
export function buildDeterministicAction(params: {
  query: string;
  ragCards: KnowledgeCard[];
  docAnswer?: string;
  docCitations?: string[];
}): ValidatedForgeAIResponse {
  const q = params.query.trim().toLowerCase();
  const topCard = params.ragCards[0];

  // 1. SQL generation intent
  if (/\b(sql|query|duckdb|parquet|rows|group by|sum|average|filter csv)\b/i.test(q)) {
    const wantsTop = /\b(top|highest|max|sort|order)\b/i.test(q);
    const wantsCount = /\b(count|group|category|categories|summar|summary|agg)\b/i.test(q);
    const sqlQuery = wantsCount
      ? 'SELECT category, COUNT(*) AS rows_count, AVG(CAST(price_usd AS DOUBLE)) AS avg_price FROM dropped_table GROUP BY category ORDER BY rows_count DESC;'
      : wantsTop
        ? 'SELECT * FROM dropped_table ORDER BY 1 DESC LIMIT 25;'
        : 'SELECT * FROM dropped_table LIMIT 100;';
    return {
      explanation: 'Generated a local DuckDB/SQL query ready to inspect your tabular data with 0 uploads.',
      action: {
        type: 'GENERATE_SQL',
        targetTable: 'dropped_table',
        sqlQuery,
        explanation: 'Runs purely in local CSV/DuckDB studio memory.',
      },
      validatedByZod: true,
    };
  }

  // 2. FFmpeg media intent
  if (/\b(video|mp4|trim|cut clip|extract audio|mp3|gif|subtitles|compress video)\b/i.test(q)) {
    const operations: Extract<ForgeAIAction, { type: 'GENERATE_FFMPEG_PLAN' }>['operations'] = [];
    if (q.includes('trim') || q.includes('cut')) operations.push({ op: 'trim', args: { startSec: 0, durationSec: 15 } });
    if (q.includes('audio') || q.includes('mp3')) operations.push({ op: 'extract_audio', args: { codec: 'libmp3lame', bitrateKbps: 192 } });
    else if (q.includes('gif')) operations.push({ op: 'gif_loop', args: { fps: 15, width: 640 } });
    else if (q.includes('subtitle')) operations.push({ op: 'burn_subtitles', args: { fontSize: 22 } });
    else operations.push({ op: 'compress', args: { crf: 26, preset: 'fast' } });

    return {
      explanation: 'Planned a local FFmpeg transformation pipeline inside your browser.',
      action: {
        type: 'GENERATE_FFMPEG_PLAN',
        operations,
        previewSummary: operations.map((o) => o.op).join(' → '),
      },
      validatedByZod: true,
    };
  }

  // 3. Multi-step recipe pipeline intent
  if (
    (q.includes('iphone') || q.includes('heic') || q.includes('photo')) &&
    (q.includes('gps') || q.includes('exif') || q.includes('shrink') || q.includes('small') || q.includes('clean'))
  ) {
    const steps = [
      { toolSlug: 'heic-to-jpg', params: { format: 'jpeg', quality: 85 } },
      { toolSlug: 'remove-metadata', params: {} },
      { toolSlug: 'image-compress', params: { quality: 80, maxWidth: 1920 } },
    ];
    return {
      explanation: 'Built a 3-step photo cleanup recipe: convert HEIC → scrub EXIF/GPS → optimize size.',
      action: {
        type: 'BUILD_PIPELINE',
        recipeName: 'Clean Web Photo Pack',
        steps,
        shareHash: encodeRecipeShareHash(steps),
      },
      validatedByZod: true,
    };
  }

  if (q.includes('pdf') && (q.includes('clean') || q.includes('number') || q.includes('shrink') || q.includes('redact'))) {
    const steps = [
      { toolSlug: 'pdf-remove-metadata', params: {} },
      { toolSlug: 'pdf-compress', params: {} },
    ];
    return {
      explanation: 'Built a 2-step PDF cleanup recipe: wipe hidden metadata → compact streams locally.',
      action: {
        type: 'BUILD_PIPELINE',
        recipeName: 'Clean Compact PDF',
        steps,
        shareHash: encodeRecipeShareHash(steps),
      },
      validatedByZod: true,
    };
  }

  // 4. Document Q&A answer if local file chunks matched
  if (params.docAnswer && params.docCitations && params.docCitations.length > 0 && /\b(summar|find|email|link|what|extract|read|explain)\b/i.test(q)) {
    return {
      explanation: params.docAnswer,
      action: {
        type: 'ANSWER_ONLY',
        citations: params.docCitations,
      },
      validatedByZod: true,
    };
  }

  // 5. Default: Route to top hybrid RAG tool match
  if (topCard) {
    return {
      explanation: `Matched **${topCard.title}** from the local KB (${topCard.category}).`,
      action: {
        type: 'OPEN_TOOL',
        toolSlug: topCard.toolSlug,
        reason: `${topCard.title}: matched your request locally.`,
      },
      validatedByZod: true,
    };
  }

  return {
    explanation: `Indexed ${params.ragCards.length} local KB cards. Ask for a specific task or drop a file to inspect it privately.`,
    action: {
      type: 'ANSWER_ONLY',
      citations: params.docCitations ?? [],
    },
    validatedByZod: true,
  };
}

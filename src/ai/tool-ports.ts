import { TOOLS_MANIFEST, getToolById, type ToolManifest, type ToolParamSchema } from '../registry/tools.manifest';

export type PortMimeType =
  | 'image/*'
  | 'image/heic'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf'
  | 'text/csv'
  | 'video/*'
  | 'audio/*'
  | 'text/plain'
  | 'application/json'
  | 'application/zip'
  | 'application/octet-stream';

export interface ParamBound {
  key: string;
  label: string;
  type: 'number' | 'select' | 'boolean' | 'text';
  defaultValue: string | number | boolean;
  min?: number;
  max?: number;
  options?: { label: string; value: string | number }[];
  unit?: string;
}

export interface ToolPortSpec {
  id: string;
  name: string;
  category: string;
  acceptedInputs: PortMimeType[];
  outputType: PortMimeType;
  defaultParams: Record<string, string | number | boolean>;
  paramBounds: Record<string, ParamBound>;
}

export interface RawPipelineStep {
  toolId: string;
  label?: string;
  params?: Record<string, unknown>;
}

export interface ResolvedPipelineStep {
  uid: string;
  toolId: string;
  label: string;
  acceptedInputs: PortMimeType[];
  outputType: PortMimeType;
  params: Record<string, string | number | boolean>;
  paramBounds: Record<string, ParamBound>;
  autoBridged: boolean;
  bridgeReason?: string;
}

export const MAX_VIBE_STEPS = 6;

const IMAGE_RASTER_INPUTS: PortMimeType[] = ['image/*', 'image/jpeg', 'image/png', 'image/webp'];
const ANY_FILE_INPUTS: PortMimeType[] = [
  'image/*',
  'image/heic',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/csv',
  'video/*',
  'audio/*',
  'text/plain',
  'application/json',
  'application/zip',
  'application/octet-stream',
];

const EXTRA_DEFAULT_BOUNDS: Record<string, Omit<ParamBound, 'key'>> = {
  quality: { label: 'Quality', type: 'number', defaultValue: 82, min: 15, max: 100, unit: '%' },
  maxWidth: { label: 'Max Width', type: 'number', defaultValue: 1920, min: 120, max: 8192, unit: 'px' },
  targetSizeKb: { label: 'Target Size (KB)', type: 'number', defaultValue: 500, min: 20, max: 25000, unit: 'KB' },
  rotation: {
    label: 'Rotation',
    type: 'select',
    defaultValue: 90,
    options: [
      { label: '0°', value: 0 },
      { label: '90°', value: 90 },
      { label: '180°', value: 180 },
      { label: '270°', value: 270 },
    ],
  },
  format: {
    label: 'Output Format',
    type: 'select',
    defaultValue: 'jpeg',
    options: [
      { label: 'JPG', value: 'jpeg' },
      { label: 'PNG', value: 'png' },
      { label: 'WebP', value: 'webp' },
    ],
  },
  bitrateKbps: { label: 'Bitrate (kbps)', type: 'number', defaultValue: 192, min: 64, max: 320, unit: 'kbps' },
  trimSeconds: { label: 'Max Duration (s)', type: 'number', defaultValue: 60, min: 5, max: 3600, unit: 's' },
};

function inferToolPorts(tool: ToolManifest): {
  acceptedInputs: PortMimeType[];
  outputType: PortMimeType;
} {
  const s = tool.slug;

  // Explicit high-traffic tools & converters
  if (s === 'heic-to-jpg' || s === 'heic-avif-codec-suite') {
    return { acceptedInputs: ['image/heic', 'image/*'], outputType: 'image/jpeg' };
  }
  if (s.includes('heic')) {
    return { acceptedInputs: ['image/heic', 'image/*'], outputType: s.includes('png') ? 'image/png' : 'image/jpeg' };
  }
  if (s === 'images-to-pdf' || s === 'jpg-to-pdf' || s === 'png-to-pdf') {
    return { acceptedInputs: IMAGE_RASTER_INPUTS, outputType: 'application/pdf' };
  }
  if (s === 'text-to-pdf' || s === 'markdown-to-pdf' || s === 'invoice-generator' || s === 'receipt-generator' || s === 'quote-generator' || s === 'bill-generator') {
    return { acceptedInputs: ['text/plain', 'text/csv', 'application/json'], outputType: 'application/pdf' };
  }
  if (s === 'pdf-to-jpg' || s === 'pdf-to-png') {
    return { acceptedInputs: ['application/pdf'], outputType: s.endsWith('-png') ? 'image/png' : 'image/jpeg' };
  }
  if (s === 'pdf-to-text' || s === 'offline-pdf-ocr' || s === 'pdf-inspector' || s === 'pdf-page-counter') {
    return { acceptedInputs: ['application/pdf'], outputType: 'text/plain' };
  }
  if (s.startsWith('pdf-') || s.includes('-pdf') || tool.intentCategory === 'pdf') {
    return { acceptedInputs: ['application/pdf'], outputType: 'application/pdf' };
  }
  if (s === 'webgpu-bg-remover' || s === 'remove-background' || s === 'remove-white-background' || s.endsWith('-to-png')) {
    return { acceptedInputs: IMAGE_RASTER_INPUTS, outputType: 'image/png' };
  }
  if (s.endsWith('-to-jpg') || s.endsWith('-to-jpeg')) {
    return { acceptedInputs: IMAGE_RASTER_INPUTS, outputType: 'image/jpeg' };
  }
  if (s.endsWith('-to-webp')) {
    return { acceptedInputs: IMAGE_RASTER_INPUTS, outputType: 'image/webp' };
  }
  if (s === 'batch-crop' || s === 'social-image-resizer' || s === 'recipe-social-photo-pack') {
    return { acceptedInputs: IMAGE_RASTER_INPUTS, outputType: 'application/zip' };
  }
  if (s === 'image-metadata' || s === 'image-dimensions' || s === 'exif-viewer') {
    return { acceptedInputs: [...IMAGE_RASTER_INPUTS, 'image/heic'], outputType: 'application/json' };
  }
  if (s === 'remove-metadata' || s === 'exif-remover') {
    return { acceptedInputs: [...IMAGE_RASTER_INPUTS, 'image/heic'], outputType: 'image/jpeg' };
  }
  if (tool.intentCategory === 'images' || tool.intentCategory === 'design' || tool.intentCategory === 'social') {
    return { acceptedInputs: [...IMAGE_RASTER_INPUTS, 'image/heic'], outputType: 'image/webp' };
  }
  if (s === 'csv-to-json' || s === 'yaml-json') {
    return { acceptedInputs: ['text/csv', 'text/plain', 'application/json'], outputType: 'application/json' };
  }
  if (s === 'json-to-csv') {
    return { acceptedInputs: ['application/json', 'text/plain'], outputType: 'text/csv' };
  }
  if (s.includes('csv') || s === 'bank-statement-csv-normalizer') {
    return { acceptedInputs: ['text/csv', 'text/plain'], outputType: 'text/csv' };
  }
  if (s.includes('json-to-') || s.includes('regex') || s.includes('text') || tool.intentCategory === 'text') {
    return { acceptedInputs: ['text/plain', 'application/json', 'text/csv'], outputType: 'text/plain' };
  }
  if (s.includes('json') || s.includes('jwt') || s.includes('yaml')) {
    return { acceptedInputs: ['application/json', 'text/plain'], outputType: 'application/json' };
  }
  if (s === 'extract-audio' || s === 'video-to-mp3' || s === 'video-to-wav' || s === 'audio-trimmer' || s === 'audio-converter') {
    return { acceptedInputs: ['video/*', 'audio/*'], outputType: 'audio/*' };
  }
  if (s === 'video-compress' || s.includes('video') || s.includes('ffmpeg') || tool.intentCategory === 'media') {
    return { acceptedInputs: ['video/*'], outputType: 'video/*' };
  }
  if (s === 'zip-create' || s === 'batch-rename' || s.includes('zip')) {
    return { acceptedInputs: ANY_FILE_INPUTS, outputType: 'application/zip' };
  }
  if (s === 'encrypt-file' || s === 'decrypt-file') {
    return { acceptedInputs: ANY_FILE_INPUTS, outputType: 'application/octet-stream' };
  }
  if (tool.intentCategory === 'data') {
    return { acceptedInputs: ['text/csv', 'application/json', 'text/plain'], outputType: 'application/json' };
  }
  if (tool.intentCategory === 'developer' || tool.intentCategory === 'career' || tool.intentCategory === 'utilities') {
    return { acceptedInputs: ['text/plain', 'application/json', 'text/csv'], outputType: 'text/plain' };
  }
  return { acceptedInputs: ANY_FILE_INPUTS, outputType: 'application/octet-stream' };
}

function buildParamBounds(tool: ToolManifest): Record<string, ParamBound> {
  const bounds: Record<string, ParamBound> = {};
  const addFromSchema = (p: ToolParamSchema) => {
    bounds[p.key] = {
      key: p.key,
      label: p.label,
      type: p.type,
      defaultValue: p.defaultValue,
      min: p.min,
      max: p.max,
      options: p.options,
      unit: p.unit,
    };
  };

  for (const p of tool.paramSchema) addFromSchema(p);

  for (const [key, val] of Object.entries(tool.defaultParams)) {
    if (!bounds[key]) {
      const preset = EXTRA_DEFAULT_BOUNDS[key];
      if (preset) {
        bounds[key] = { key, ...preset, defaultValue: val };
      } else if (typeof val === 'number') {
        bounds[key] = { key, label: key, type: 'number', defaultValue: val, min: 0, max: 100000 };
      } else if (typeof val === 'boolean') {
        bounds[key] = { key, label: key, type: 'boolean', defaultValue: val };
      } else {
        bounds[key] = { key, label: key, type: 'text', defaultValue: String(val) };
      }
    }
  }

  // Provide helpful compression / format knobs on common image/media tools
  const s = tool.slug;
  if (
    (s.includes('compress') || s.includes('optimizer') || s.includes('heic-to-jpg') || s.includes('image-convert')) &&
    !bounds.quality
  ) {
    bounds.quality = { ...EXTRA_DEFAULT_BOUNDS.quality, key: 'quality' };
  }
  if ((s.includes('compress') || s.includes('shrink')) && !bounds.targetSizeKb && !s.includes('video')) {
    bounds.targetSizeKb = { ...EXTRA_DEFAULT_BOUNDS.targetSizeKb, key: 'targetSizeKb' };
  }
  if ((s === 'image-compress' || s === 'image-convert' || s === 'remove-metadata') && !bounds.format) {
    bounds.format = { ...EXTRA_DEFAULT_BOUNDS.format, key: 'format', defaultValue: 'jpeg' };
  }

  return bounds;
}

const PORT_CACHE = new Map<string, ToolPortSpec>();

export function getToolPortSpec(toolId: string): ToolPortSpec | undefined {
  const cached = PORT_CACHE.get(toolId);
  if (cached) return cached;
  const tool = getToolById(toolId);
  if (!tool) return undefined;
  const ports = inferToolPorts(tool);
  const paramBounds = buildParamBounds(tool);
  const defaultParams: Record<string, string | number | boolean> = {};
  for (const [k, b] of Object.entries(paramBounds)) {
    defaultParams[k] = b.defaultValue;
  }
  const spec: ToolPortSpec = {
    id: tool.id,
    name: tool.name,
    category: tool.intentCategory,
    acceptedInputs: ports.acceptedInputs,
    outputType: ports.outputType,
    defaultParams: { ...defaultParams, ...tool.defaultParams },
    paramBounds,
  };
  PORT_CACHE.set(toolId, spec);
  return spec;
}

export function getAllToolPortSpecs(): ToolPortSpec[] {
  return TOOLS_MANIFEST.map((t) => getToolPortSpec(t.id)!);
}

/** Strict parameter validation & clamping (zero arbitrary keys / eval vectors). */
export function clampToolParams(
  toolId: string,
  rawParams: Record<string, unknown> = {},
): Record<string, string | number | boolean> {
  const spec = getToolPortSpec(toolId);
  if (!spec) return {};

  const out: Record<string, string | number | boolean> = { ...spec.defaultParams };
  const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);

  for (const [key, rawVal] of Object.entries(rawParams)) {
    if (forbiddenKeys.has(key) || rawVal === undefined || rawVal === null) continue;
    const bound = spec.paramBounds[key] ?? EXTRA_DEFAULT_BOUNDS[key];

    if (bound) {
      if (bound.type === 'number') {
        const n = Number(rawVal);
        if (Number.isFinite(n)) {
          const min = bound.min ?? -1_000_000;
          const max = bound.max ?? 1_000_000;
          out[key] = Math.max(min, Math.min(max, Math.round(n * 100) / 100));
        }
      } else if (bound.type === 'select' && bound.options?.length) {
        const hit = bound.options.find((o) => String(o.value) === String(rawVal));
        out[key] = hit ? hit.value : bound.defaultValue;
      } else if (bound.type === 'boolean') {
        out[key] = Boolean(rawVal);
      } else if (typeof rawVal === 'string') {
        out[key] = rawVal.slice(0, 280);
      }
    } else if (typeof rawVal === 'string' || typeof rawVal === 'number' || typeof rawVal === 'boolean') {
      out[key] = typeof rawVal === 'string' ? rawVal.slice(0, 280) : rawVal;
    }
  }
  return out;
}

export function isPortCompatible(outputType: PortMimeType, acceptedInputs: PortMimeType[]): boolean {
  if (acceptedInputs.includes(outputType)) return true;
  if (acceptedInputs.includes('application/octet-stream')) return true;
  // Wildcard image/* accepts standard raster outputs (JPEG/PNG/WebP), while image/heic requires conversion first
  if (
    acceptedInputs.includes('image/*') &&
    (outputType === 'image/jpeg' || outputType === 'image/png' || outputType === 'image/webp' || outputType === 'image/*')
  ) {
    return true;
  }
  if (acceptedInputs.includes('video/*') && outputType === 'video/*') return true;
  if (acceptedInputs.includes('audio/*') && outputType === 'audio/*') return true;
  if (acceptedInputs.includes('text/plain') && (outputType === 'text/csv' || outputType === 'application/json')) {
    return true;
  }
  return false;
}

interface BridgeRule {
  match: (out: PortMimeType, nextAccepted: PortMimeType[], nextToolId: string) => boolean;
  insertToolIds: string[];
  reason: string;
}

const BRIDGE_RULES: BridgeRule[] = [
  {
    // Direct mismatch e.g. image/heic -> pdf-merge
    match: (out, nextAccepted) => out === 'image/heic' && nextAccepted.includes('application/pdf') && !nextAccepted.includes('image/*'),
    insertToolIds: ['heic-to-jpg', 'images-to-pdf'],
    reason: 'Auto-bridged HEIC -> JPG -> PDF for document compatibility',
  },
  {
    match: (out, nextAccepted) => out === 'image/heic' && !nextAccepted.includes('image/heic'),
    insertToolIds: ['heic-to-jpg'],
    reason: 'Auto-bridged HEIC -> JPG for image processing',
  },
  {
    match: (out, nextAccepted) =>
      (out === 'image/jpeg' || out === 'image/png' || out === 'image/webp' || out === 'image/*') &&
      nextAccepted.includes('application/pdf') &&
      !nextAccepted.includes('image/*'),
    insertToolIds: ['images-to-pdf'],
    reason: 'Auto-bridged image -> PDF before PDF operation',
  },
  {
    match: (out, nextAccepted) =>
      out === 'text/csv' &&
      nextAccepted.includes('application/json') &&
      !nextAccepted.includes('text/csv'),
    insertToolIds: ['csv-to-json'],
    reason: 'Auto-bridged CSV -> JSON for JSON processing',
  },
  {
    match: (out, nextAccepted) =>
      (out === 'text/csv' || out === 'text/plain' || out === 'application/json') &&
      nextAccepted.includes('application/pdf') &&
      !nextAccepted.includes('text/plain'),
    insertToolIds: ['text-to-pdf'],
    reason: 'Auto-bridged text/data -> PDF document',
  },
  {
    match: (out, nextAccepted) =>
      out === 'video/*' && nextAccepted.includes('audio/*') && !nextAccepted.includes('video/*'),
    insertToolIds: ['extract-audio'],
    reason: 'Auto-bridged video -> audio stream extraction',
  },
];

function makeStep(
  toolId: string,
  opts: {
    label?: string;
    params?: Record<string, unknown>;
    autoBridged?: boolean;
    bridgeReason?: string;
    idx: number;
  },
): ResolvedPipelineStep | null {
  const spec = getToolPortSpec(toolId);
  if (!spec) return null;
  return {
    uid: `${toolId}-${opts.idx}-${Math.random().toString(36).slice(2, 6)}`,
    toolId: spec.id,
    label: opts.label?.trim() || spec.name,
    acceptedInputs: spec.acceptedInputs,
    outputType: spec.outputType,
    params: clampToolParams(spec.id, opts.params),
    paramBounds: spec.paramBounds,
    autoBridged: Boolean(opts.autoBridged),
    bridgeReason: opts.bridgeReason,
  };
}

/**
 * Deterministic Bridge Auto-Resolver (`resolvePipelineBridges`):
 * Validates I/O compatibility between adjacent steps, inserts required format bridges
 * badged as `autoBridged`, clamps parameters, and enforces a strict 6-step maximum.
 */
export function resolvePipelineBridges(rawSteps: RawPipelineStep[]): ResolvedPipelineStep[] {
  const validated: ResolvedPipelineStep[] = [];

  for (let i = 0; i < rawSteps.length && validated.length < MAX_VIBE_STEPS; i++) {
    const raw = rawSteps[i];
    if (!raw || typeof raw.toolId !== 'string') continue;
    const candidate = makeStep(raw.toolId, {
      label: raw.label,
      params: raw.params,
      idx: i,
    });
    if (!candidate) continue;

    if (validated.length > 0) {
      const prev = validated[validated.length - 1];
      if (!isPortCompatible(prev.outputType, candidate.acceptedInputs)) {
        const rule = BRIDGE_RULES.find((r) => r.match(prev.outputType, candidate.acceptedInputs, candidate.toolId));
        if (rule) {
          for (const bridgeId of rule.insertToolIds) {
            if (validated.length >= MAX_VIBE_STEPS - 1) break;
            if (validated[validated.length - 1]?.toolId === bridgeId || bridgeId === candidate.toolId) continue;
            const bridgeStep = makeStep(bridgeId, {
              autoBridged: true,
              bridgeReason: rule.reason,
              idx: validated.length,
            });
            if (bridgeStep) validated.push(bridgeStep);
          }
        }
      }
    }

    if (validated.length < MAX_VIBE_STEPS) {
      validated.push(candidate);
    }
  }

  return validated.slice(0, MAX_VIBE_STEPS);
}

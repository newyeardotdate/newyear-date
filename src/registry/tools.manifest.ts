import {
  CATEGORIES_META,
  CATEGORY_MEMBERSHIPS,
  type CategoryId,
  type CategoryMeta,
} from './jellykit-categories';
import { JELLYKIT_TOOLS_PART_1, type RawJellykitEntry } from './jellykit-tools-1';
import { JELLYKIT_TOOLS_PART_2 } from './jellykit-tools-2';

export { CATEGORIES_META, type CategoryId, type CategoryMeta };

export type HumanIntentCategory = CategoryId;

export type ToolSubGroup =
  | 'Convert'
  | 'Edit & Optimize'
  | 'Inspect & Validate'
  | 'Generate'
  | 'Calculate'
  | 'Security'
  | 'AI & WASM'
  | 'Recipes';

export const TOOL_SUBGROUPS: ToolSubGroup[] = [
  'Convert',
  'Edit & Optimize',
  'Inspect & Validate',
  'Generate',
  'Calculate',
  'Security',
  'AI & WASM',
  'Recipes',
];

export type WorkerModuleType =
  | 'pdf-worker'
  | 'image-worker'
  | 'media-worker'
  | 'data-worker'
  | 'dev-worker'
  | 'ai-worker';

export type DetectedKind =
  | 'pdf'
  | 'heic'
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'gif'
  | 'mp4'
  | 'webm'
  | 'mp3'
  | 'wav'
  | 'csv'
  | 'parquet'
  | 'zip'
  | 'json'
  | 'jwt'
  | 'yaml'
  | 'url'
  | 'markdown'
  | 'text'
  | 'unknown';

export interface ToolParamSchema {
  key: string;
  label: string;
  type: 'number' | 'select' | 'boolean' | 'text';
  defaultValue: string | number | boolean;
  options?: { label: string; value: string | number }[];
  min?: number;
  max?: number;
  unit?: string;
}

export interface ToolManifest {
  id: string;
  slug: string;
  name: string;
  shortActionLabel: string;
  tagline: string;
  intentCategory: CategoryId;
  categories: CategoryId[];
  subGroup: ToolSubGroup;
  acceptedMime: string[];
  acceptedKinds: DetectedKind[];
  workerModule: WorkerModuleType;
  defaultParams: Record<string, string | number | boolean>;
  paramSchema: ToolParamSchema[];
  xpReward: number;
  estimatedMinutesSaved: number;
  chainWith: string[];
  wave: 1 | 2 | 3;
  featured?: boolean;
  synonyms: string[];
  seo: {
    title: string;
    description: string;
  };
}

// Build reverse lookup from slug -> multi-tagged categories (matching Jellykit's 13 hubs)
const slugToCategories = new Map<string, CategoryId[]>();
for (const [cat, slugs] of Object.entries(CATEGORY_MEMBERSHIPS) as [
  Exclude<CategoryId, 'recipes'>,
  string[],
][]) {
  for (const slug of slugs) {
    const existing = slugToCategories.get(slug);
    if (existing) {
      if (!existing.includes(cat)) existing.push(cat);
    } else {
      slugToCategories.set(slug, [cat]);
    }
  }
}

const FEATURED_SLUGS = new Set([
  'pdf-merge',
  'pdf-compress',
  'pdf-redact',
  'heic-to-jpg',
  'image-compress',
  'remove-background',
  'photo-editor',
  'json-formatter',
  'jwt-decoder',
  'csv-studio',
  'regex-tester',
  'qr-generator',
  'latex-editor',
  'xlsx-to-pdf',
  'ai-token-counter',
  'encrypt-file',
  'video-trim',
  'invoice-generator',
]);

function inferSubGroup(slug: string, primary: CategoryId): ToolSubGroup {
  if (primary === 'recipes' || slug.startsWith('recipe-')) return 'Recipes';
  if (
    slug.includes('ai-') ||
    slug.includes('whisper') ||
    slug.includes('duckdb') ||
    slug.includes('ocr') ||
    slug.includes('webgpu') ||
    slug.includes('nl-to-sql') ||
    slug.includes('3d-poster')
  ) {
    return 'AI & WASM';
  }
  if (
    slug.includes('calculator') ||
    slug.includes('converter') ||
    slug.includes('counter') ||
    slug.includes('ratio') ||
    slug.includes('interest') ||
    slug.includes('average') ||
    slug.includes('checker') ||
    slug.includes('solver') ||
    slug.includes('bmi') ||
    slug.includes('calorie') ||
    slug.includes('roi') ||
    slug.includes('roas') ||
    slug.includes('margin')
  ) {
    return slug.includes('-to-') || slug.includes('converter') ? 'Convert' : 'Calculate';
  }
  if (
    slug.includes('-to-') ||
    slug.includes('yaml-json') ||
    slug.includes('convert') ||
    slug.includes('escape') ||
    slug.includes('encode') ||
    slug.includes('decode') ||
    slug.includes('lowercase') ||
    slug.includes('uppercase') ||
    slug.includes('-case')
  ) {
    return 'Convert';
  }
  if (
    slug.includes('encrypt') ||
    slug.includes('decrypt') ||
    slug.includes('redact') ||
    slug.includes('password') ||
    slug.includes('passphrase') ||
    slug.includes('hash') ||
    slug.includes('totp') ||
    slug.includes('ssh-key') ||
    slug.includes('rsa-key') ||
    slug.includes('secret') ||
    slug.includes('protect') ||
    slug.includes('unlock')
  ) {
    return 'Security';
  }
  if (
    slug.includes('inspect') ||
    slug.includes('viewer') ||
    slug.includes('validator') ||
    slug.includes('analyzer') ||
    slug.includes('compare') ||
    slug.includes('diff') ||
    slug.includes('metadata') ||
    slug.includes('detector') ||
    slug.includes('preview') ||
    slug.includes('tester') ||
    slug.includes('finder') ||
    slug.includes('lookup')
  ) {
    return 'Inspect & Validate';
  }
  if (
    slug.includes('generator') ||
    slug.includes('maker') ||
    slug.includes('builder') ||
    slug.includes('invoice') ||
    slug.includes('receipt') ||
    slug.includes('quote') ||
    slug.includes('qr') ||
    slug.includes('barcode') ||
    slug.includes('mockup')
  ) {
    return 'Generate';
  }
  return 'Edit & Optimize';
}

function inferAcceptedKinds(slug: string, primary: CategoryId): DetectedKind[] {
  if (slug.includes('heic')) return ['heic', 'jpeg', 'png'];
  if (primary === 'pdf' || slug.includes('pdf')) return ['pdf'];
  if (primary === 'images' || slug.includes('image') || slug.includes('exif')) {
    return ['jpeg', 'png', 'webp', 'heic', 'gif'];
  }
  if (primary === 'media' || slug.includes('video') || slug.includes('audio')) {
    return ['mp4', 'webm', 'mp3', 'wav'];
  }
  if (slug.includes('parquet') || slug.includes('csv') || primary === 'data') {
    return ['csv', 'parquet', 'json'];
  }
  if (slug.includes('jwt')) return ['jwt', 'text'];
  if (slug.includes('json')) return ['json', 'text'];
  if (slug.includes('yaml')) return ['yaml', 'json', 'text'];
  if (slug.includes('markdown')) return ['markdown', 'text'];
  if (slug.includes('zip') || slug.includes('archive')) return ['zip'];
  if (slug.includes('url') || slug.includes('utm')) return ['url', 'text'];
  if (primary === 'text') return ['text', 'markdown'];
  if (primary === 'security' || primary === 'files') {
    return ['pdf', 'jpeg', 'png', 'zip', 'json', 'csv', 'unknown'];
  }
  return ['text', 'json'];
}

function inferWorkerModule(primary: CategoryId, slug: string): WorkerModuleType {
  if (primary === 'pdf' || slug.includes('pdf')) return 'pdf-worker';
  if (primary === 'images' || primary === 'design') return 'image-worker';
  if (primary === 'media') return 'media-worker';
  if (primary === 'data') return 'data-worker';
  if (slug.includes('ai') || slug.includes('whisper') || slug.includes('webgpu')) return 'ai-worker';
  return 'dev-worker';
}

function inferWave(slug: string, primary: CategoryId): 1 | 2 | 3 {
  if (
    slug.includes('video-') ||
    slug.includes('audio-') ||
    slug.includes('whisper') ||
    slug.includes('ocr') ||
    slug.includes('duckdb') ||
    slug.includes('nl-to-sql') ||
    slug.includes('remove-background') ||
    slug.includes('green-screen') ||
    slug.includes('ffmpeg') ||
    slug.includes('3d-poster') ||
    slug.includes('seamless-video') ||
    slug.includes('happy-birthday-video') ||
    primary === 'media'
  ) {
    return 2;
  }
  if (slug.includes('local-llm')) return 3;
  return 1;
}

function inferChains(slug: string, primary: CategoryId): string[] {
  if (slug === 'heic-to-jpg' || slug === 'image-convert') return ['remove-metadata', 'image-compress'];
  if (slug === 'image-compress') return ['remove-metadata', 'zip-create'];
  if (slug === 'pdf-merge') return ['pdf-compress', 'pdf-redact'];
  if (slug === 'pdf-compress') return ['pdf-redact', 'encrypt-file'];
  if (slug === 'json-formatter') return ['json-to-typescript', 'yaml-json'];
  if (slug === 'csv-cleaner') return ['csv-to-json', 'csv-chart'];
  if (primary === 'images') return ['image-compress', 'remove-metadata'];
  if (primary === 'pdf') return ['pdf-compress', 'pdf-remove-metadata'];
  if (primary === 'data') return ['json-formatter', 'csv-to-sql'];
  return [];
}

function toManifest([slug, name, tagline]: RawJellykitEntry): ToolManifest {
  const categories = slugToCategories.get(slug) ?? ['utilities'];
  const primary = categories[0];
  const subGroup = inferSubGroup(slug, primary);
  const wave = inferWave(slug, primary);
  const workerModule = inferWorkerModule(primary, slug);
  const acceptedKinds = inferAcceptedKinds(slug, primary);

  return {
    id: slug,
    slug,
    name,
    shortActionLabel: name,
    tagline,
    intentCategory: primary,
    categories,
    subGroup,
    acceptedMime: [],
    acceptedKinds,
    workerModule,
    defaultParams: {},
    paramSchema: [],
    xpReward: wave === 1 ? 15 : 25,
    estimatedMinutesSaved: wave === 1 ? 4 : 8,
    chainWith: inferChains(slug, primary),
    wave,
    featured: FEATURED_SLUGS.has(slug),
    synonyms: [slug.replace(/-/g, ' '), primary, subGroup.toLowerCase()],
    seo: {
      title: `${name} | 100% Browser-Local | newyear.date`,
      description: `${tagline}. Runs strictly offline inside your browser RAM with zero server uploads.`,
    },
  };
}

// 15 Blueprint-Exclusive Advanced WASM/WebGPU/AI & 1-Click Pipeline Engines
const BLUEPRINT_EXCLUSIVE_TOOLS: ToolManifest[] = [
  {
    id: 'offline-pdf-ocr',
    slug: 'offline-pdf-ocr',
    name: 'Offline Multi-Language OCR (Tesseract)',
    shortActionLabel: 'PDF / Image OCR',
    tagline: 'Extract selectable text or export searchable PDFs from scans offline via Tesseract WASM.',
    intentCategory: 'pdf',
    categories: ['pdf', 'images', 'text'],
    subGroup: 'AI & WASM',
    acceptedMime: ['application/pdf', 'image/png', 'image/jpeg'],
    acceptedKinds: ['pdf', 'png', 'jpeg'],
    workerModule: 'pdf-worker',
    defaultParams: { language: 'eng', outputFormat: 'text' },
    paramSchema: [
      {
        key: 'language',
        label: 'OCR Language',
        type: 'select',
        defaultValue: 'eng',
        options: [
          { label: 'English', value: 'eng' },
          { label: 'Spanish', value: 'spa' },
          { label: 'German', value: 'deu' },
          { label: 'Hindi', value: 'hin' },
        ],
      },
    ],
    xpReward: 25,
    estimatedMinutesSaved: 8,
    chainWith: ['pdf-compress', 'text-cleaner'],
    wave: 2,
    featured: true,
    synonyms: ['tesseract', 'scan to text', 'searchable pdf', 'invoice ocr'],
    seo: {
      title: 'Offline Multi-Language PDF & Image OCR | newyear.date',
      description: 'Run Tesseract.js WASM OCR offline on scanned invoices, contracts, and receipts.',
    },
  },
  {
    id: 'pdf-target-size-shrink',
    slug: 'compress-pdf-under-200kb',
    name: 'PDF Target-Size Shrink (<200 KB)',
    shortActionLabel: 'Shrink PDF <200KB',
    tagline: 'Re-compress embedded PDF XObjects via MozJPEG at calculated DPI targets for strict upload caps.',
    intentCategory: 'pdf',
    categories: ['pdf', 'files'],
    subGroup: 'Edit & Optimize',
    acceptedMime: ['application/pdf'],
    acceptedKinds: ['pdf'],
    workerModule: 'pdf-worker',
    defaultParams: { targetMaxKb: 200, dpi: 150, imageQuality: 78 },
    paramSchema: [
      { key: 'targetMaxKb', label: 'Target Max KB', type: 'number', defaultValue: 200, min: 40, max: 10000 },
      { key: 'dpi', label: 'Target DPI', type: 'number', defaultValue: 150, min: 72, max: 300 },
      { key: 'imageQuality', label: 'MozJPEG Quality', type: 'number', defaultValue: 78, min: 30, max: 95 },
    ],
    xpReward: 20,
    estimatedMinutesSaved: 6,
    chainWith: ['pdf-redact', 'encrypt-file'],
    wave: 1,
    featured: true,
    synonyms: ['200kb pdf', 'portal pdf compress', 'target size pdf'],
    seo: {
      title: 'Compress PDF Under 200KB Locally | newyear.date',
      description: 'Hit strict portal upload limits locally with DPI-targeted PDF image compression.',
    },
  },
  {
    id: 'webgpu-bg-remover',
    slug: 'webgpu-ai-background-remover',
    name: 'WebGPU AI Background Remover (RMBG)',
    shortActionLabel: 'WebGPU BG Remove',
    tagline: 'Isolate foreground subjects locally via quantized RMBG-1.4 / MODNet on ONNX Runtime WebGPU.',
    intentCategory: 'images',
    categories: ['images', 'design'],
    subGroup: 'AI & WASM',
    acceptedMime: ['image/jpeg', 'image/png', 'image/webp'],
    acceptedKinds: ['jpeg', 'png', 'webp'],
    workerModule: 'ai-worker',
    defaultParams: { model: 'rmbg-1.4-q8', edgeRefine: true },
    paramSchema: [{ key: 'edgeRefine', label: 'Refine Alpha Edges', type: 'boolean', defaultValue: true }],
    xpReward: 25,
    estimatedMinutesSaved: 6,
    chainWith: ['batch-crop', 'image-compress'],
    wave: 2,
    featured: true,
    synonyms: ['rmbg', 'modnet', 'onnx background remove', 'transparent png ai'],
    seo: {
      title: 'WebGPU AI Background Remover (RMBG-1.4) | newyear.date',
      description: 'Run quantized subject segmentation locally on WebGPU with zero cloud API fees.',
    },
  },
  {
    id: 'heic-avif-codec-suite',
    slug: 'nextgen-avif-mozjpeg-codec-suite',
    name: 'Next-Gen @jsquash AVIF & MozJPEG Suite',
    shortActionLabel: 'AVIF / MozJPEG Suite',
    tagline: 'Bundle @jsquash WASM encoders (MozJPEG, WebP, AVIF, OxiPNG) + libheif-js with byte-savings readouts.',
    intentCategory: 'images',
    categories: ['images', 'design', 'files'],
    subGroup: 'Convert',
    acceptedMime: ['image/heic', 'image/jpeg', 'image/png', 'image/webp'],
    acceptedKinds: ['heic', 'jpeg', 'png', 'webp'],
    workerModule: 'image-worker',
    defaultParams: { format: 'avif', quality: 78, stripExif: true },
    paramSchema: [
      {
        key: 'format',
        label: 'Codec',
        type: 'select',
        defaultValue: 'avif',
        options: [
          { label: 'AVIF (@jsquash)', value: 'avif' },
          { label: 'WebP', value: 'webp' },
          { label: 'MozJPEG', value: 'jpeg' },
          { label: 'OxiPNG', value: 'png' },
        ],
      },
      { key: 'quality', label: 'Quality %', type: 'number', defaultValue: 78, min: 20, max: 100 },
    ],
    xpReward: 20,
    estimatedMinutesSaved: 5,
    chainWith: ['remove-metadata', 'zip-create'],
    wave: 1,
    featured: true,
    synonyms: ['jsquash', 'mozjpeg', 'avif encoder', 'oxipng', 'libheif'],
    seo: {
      title: 'WebAssembly AVIF, WebP & MozJPEG Batch Encoder | newyear.date',
      description: 'Encode next-gen AVIF, WebP, and MozJPEG images offline via @jsquash WebAssembly.',
    },
  },
  {
    id: 'whisper-auto-subtitles',
    slug: 'local-whisper-auto-subtitles',
    name: 'Local Whisper Auto-Subtitles (.SRT / .VTT)',
    shortActionLabel: 'Whisper Subtitles',
    tagline: 'Transcribe audio/video locally via quantized Whisper in a Web Worker into .srt / .vtt captions.',
    intentCategory: 'media',
    categories: ['media', 'text', 'social'],
    subGroup: 'AI & WASM',
    acceptedMime: ['video/mp4', 'video/webm', 'audio/mpeg', 'audio/wav'],
    acceptedKinds: ['mp4', 'webm', 'mp3', 'wav'],
    workerModule: 'ai-worker',
    defaultParams: { model: 'whisper-tiny', format: 'srt' },
    paramSchema: [
      {
        key: 'format',
        label: 'Subtitle Format',
        type: 'select',
        defaultValue: 'srt',
        options: [
          { label: 'SubRip (.srt)', value: 'srt' },
          { label: 'WebVTT (.vtt)', value: 'vtt' },
        ],
      },
    ],
    xpReward: 25,
    estimatedMinutesSaved: 12,
    chainWith: ['video-trim', 'video-compress'],
    wave: 2,
    featured: true,
    synonyms: ['whisper', 'transcribe video', 'auto captions', 'srt generator'],
    seo: {
      title: 'Local Whisper Video & Audio Subtitles (.SRT) | newyear.date',
      description: 'Generate .srt and .vtt captions locally using quantized Whisper in your browser.',
    },
  },
  {
    id: 'prompt-to-ffmpeg-planner',
    slug: 'prompt-to-ffmpeg-clip-planner',
    name: 'Prompt-to-FFmpeg Clip Planner',
    shortActionLabel: 'Prompt-to-FFmpeg',
    tagline: 'Map natural-language clip instructions into validated FFmpeg filtergraphs with timeline preview.',
    intentCategory: 'media',
    categories: ['media', 'developer'],
    subGroup: 'AI & WASM',
    acceptedMime: ['video/mp4', 'video/webm'],
    acceptedKinds: ['mp4', 'webm'],
    workerModule: 'media-worker',
    defaultParams: { instruction: 'cut 0:05 to 0:22, crop 9:16 vertical, normalize audio' },
    paramSchema: [{ key: 'instruction', label: 'Clip Instruction', type: 'text', defaultValue: 'cut 0:05 to 0:22, crop 9:16 vertical' }],
    xpReward: 25,
    estimatedMinutesSaved: 10,
    chainWith: ['video-compress', 'whisper-auto-subtitles'],
    wave: 2,
    synonyms: ['ffmpeg filtergraph', 'ai video trim', 'ffmpeg planner'],
    seo: {
      title: 'Prompt-to-FFmpeg Visual Clip Planner | newyear.date',
      description: 'Convert plain-English video edits into validated local FFmpeg WASM filtergraphs.',
    },
  },
  {
    id: 'duckdb-parquet-viewer',
    slug: 'duckdb-100mb-csv-parquet-viewer',
    name: 'DuckDB 100 MB+ CSV & Parquet Viewer',
    shortActionLabel: 'DuckDB CSV / Parquet',
    tagline: 'Mount million-row CSV & Parquet files in DuckDB-WASM virtual filesystems without crashing Excel.',
    intentCategory: 'data',
    categories: ['data', 'files', 'developer'],
    subGroup: 'AI & WASM',
    acceptedMime: ['text/csv', 'application/vnd.apache.parquet'],
    acceptedKinds: ['csv', 'parquet'],
    workerModule: 'data-worker',
    defaultParams: { limit: 1000, deduplicate: false },
    paramSchema: [
      { key: 'limit', label: 'Preview Rows', type: 'number', defaultValue: 1000, min: 50, max: 50000 },
      { key: 'deduplicate', label: 'Deduplicate Rows', type: 'boolean', defaultValue: false },
    ],
    xpReward: 25,
    estimatedMinutesSaved: 10,
    chainWith: ['nl-to-sql-studio', 'csv-to-json'],
    wave: 2,
    featured: true,
    synonyms: ['duckdb', 'large csv', 'parquet viewer', 'million row csv'],
    seo: {
      title: 'Open 100MB+ CSV & Parquet Files in Browser (DuckDB) | newyear.date',
      description: 'Sort, filter, and deduplicate massive CSV and Parquet files locally with DuckDB-WASM.',
    },
  },
  {
    id: 'nl-to-sql-studio',
    slug: 'natural-language-sql-studio',
    name: 'Natural-Language-to-SQL Studio',
    shortActionLabel: 'NL-to-SQL Studio',
    tagline: 'Inspect local CSV/Parquet column schemas and run safe read-only DuckDB SELECT queries + charts.',
    intentCategory: 'data',
    categories: ['data', 'developer'],
    subGroup: 'AI & WASM',
    acceptedMime: ['text/csv', 'application/vnd.apache.parquet'],
    acceptedKinds: ['csv', 'parquet'],
    workerModule: 'data-worker',
    defaultParams: { query: 'SELECT * FROM dataset LIMIT 100;' },
    paramSchema: [{ key: 'query', label: 'SQL Query', type: 'text', defaultValue: 'SELECT * FROM dataset LIMIT 100;' }],
    xpReward: 25,
    estimatedMinutesSaved: 10,
    chainWith: ['duckdb-parquet-viewer', 'csv-chart'],
    wave: 2,
    featured: true,
    synonyms: ['sql on csv', 'ask csv', 'duckdb sql studio'],
    seo: {
      title: 'Natural-Language-to-SQL Studio for Local CSV/Parquet | newyear.date',
      description: 'Run safe read-only DuckDB SQL queries and charts on local datasets without uploading rows.',
    },
  },
  {
    id: 'json-to-zod-generator',
    slug: 'json-to-zod-schema-generator',
    name: 'JSON to Zod Validation Schema',
    shortActionLabel: 'JSON → Zod Schema',
    tagline: 'Infer strict TypeScript Zod validation schemas from any JSON sample payload locally.',
    intentCategory: 'developer',
    categories: ['developer', 'data'],
    subGroup: 'Convert',
    acceptedMime: ['application/json', 'text/plain'],
    acceptedKinds: ['json', 'text'],
    workerModule: 'dev-worker',
    defaultParams: { schemaName: 'PayloadSchema' },
    paramSchema: [{ key: 'schemaName', label: 'Schema Name', type: 'text', defaultValue: 'PayloadSchema' }],
    xpReward: 15,
    estimatedMinutesSaved: 4,
    chainWith: ['json-to-typescript', 'json-formatter'],
    wave: 1,
    featured: true,
    synonyms: ['zod', 'json to zod', 'typescript validator'],
    seo: {
      title: 'JSON to Zod Schema Generator | Local | newyear.date',
      description: 'Generate strict Zod schemas from JSON payloads directly in your browser.',
    },
  },
  {
    id: 'local-llm-pipeline-planner',
    slug: 'local-llm-rag-pipeline-planner',
    name: 'WebLLM + Hybrid RAG Action Planner',
    shortActionLabel: 'Local AI Planner',
    tagline: 'Opt-in 4-bit WebGPU LLM + Voy/Minisearch RAG emitting constrained JSON tool workflows offline.',
    intentCategory: 'developer',
    categories: ['developer', 'utilities'],
    subGroup: 'AI & WASM',
    acceptedMime: [],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'ai-worker',
    defaultParams: { modelTier: 'qwen-2.5-0.5b' },
    paramSchema: [],
    xpReward: 30,
    estimatedMinutesSaved: 8,
    chainWith: [],
    wave: 3,
    synonyms: ['webllm', 'local ai', 'rag planner', 'qwen webgpu'],
    seo: {
      title: 'Browser-Local WebLLM & Hybrid RAG Planner | newyear.date',
      description: 'Plan multi-step local file workflows offline with opt-in WebGPU quantized models.',
    },
  },
  // 5 1-Click Recipes (2 from Blueprint + 3 from Jellykit /pipelines/)
  {
    id: 'recipe-web-ready-image-pack',
    slug: 'recipe-web-ready-image-pack',
    name: '1-Click Web-Ready Image Pack',
    shortActionLabel: 'Web-Ready Image Pack',
    tagline: 'Resize to Web Max Width → Strip EXIF & GPS Metadata → Encode Optimized WebP.',
    intentCategory: 'recipes',
    categories: ['recipes', 'images'],
    subGroup: 'Recipes',
    acceptedMime: ['image/heic', 'image/jpeg', 'image/png'],
    acceptedKinds: ['heic', 'jpeg', 'png'],
    workerModule: 'image-worker',
    defaultParams: { maxWidth: 1920, quality: 82 },
    paramSchema: [],
    xpReward: 50,
    estimatedMinutesSaved: 10,
    chainWith: [],
    wave: 1,
    featured: true,
    synonyms: ['web ready image pipeline', 'resize strip webp'],
    seo: {
      title: '1-Click Web-Ready Image Pipeline | newyear.date',
      description: 'Resize, scrub EXIF/GPS, and encode WebP in a single browser-local pass.',
    },
  },
  {
    id: 'recipe-clean-text-pipeline',
    slug: 'recipe-clean-text-pipeline',
    name: '1-Click Clean Text Pipeline',
    shortActionLabel: 'Clean Text Pipeline',
    tagline: 'Strip HTML & Decode Entities → Normalize Whitespace → Deduplicate Lines → Word Audit.',
    intentCategory: 'recipes',
    categories: ['recipes', 'text'],
    subGroup: 'Recipes',
    acceptedMime: ['text/plain', 'text/html'],
    acceptedKinds: ['text', 'markdown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 50,
    estimatedMinutesSaved: 8,
    chainWith: [],
    wave: 1,
    featured: true,
    synonyms: ['clean text pipeline', 'strip html dedupe'],
    seo: {
      title: '1-Click Clean Text Pipeline | newyear.date',
      description: 'Clean HTML, normalize whitespace, deduplicate lines, and count words locally.',
    },
  },
  {
    id: 'recipe-dev-json-pipeline',
    slug: 'recipe-dev-json-pipeline',
    name: '1-Click Dev JSON Pipeline',
    shortActionLabel: 'Dev JSON Pipeline',
    tagline: 'Parse & Pretty-Format JSON → Deep Sort Object Keys → Convert to YAML / CSV / TS.',
    intentCategory: 'recipes',
    categories: ['recipes', 'developer', 'data'],
    subGroup: 'Recipes',
    acceptedMime: ['application/json'],
    acceptedKinds: ['json', 'text'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 50,
    estimatedMinutesSaved: 8,
    chainWith: [],
    wave: 1,
    featured: true,
    synonyms: ['dev json pipeline', 'format sort json'],
    seo: {
      title: '1-Click Dev JSON Pipeline | newyear.date',
      description: 'Format, sort keys, and convert JSON to YAML, CSV, or TypeScript locally.',
    },
  },
  {
    id: 'recipe-social-photo-pack',
    slug: 'recipe-social-photo-pack',
    name: '1-Click E-Commerce & Social Photo Pack',
    shortActionLabel: 'Social Photo Pack',
    tagline: 'HEIC Decode → Strip GPS/EXIF → 1:1 & 9:16 Crops → 82% WebP → ZIP.',
    intentCategory: 'recipes',
    categories: ['recipes', 'images', 'social'],
    subGroup: 'Recipes',
    acceptedMime: ['image/heic', 'image/jpeg', 'image/png'],
    acceptedKinds: ['heic', 'jpeg', 'png'],
    workerModule: 'image-worker',
    defaultParams: { quality: 82, stripExif: true },
    paramSchema: [],
    xpReward: 50,
    estimatedMinutesSaved: 12,
    chainWith: [],
    wave: 1,
    featured: true,
    synonyms: ['ecommerce pack', 'social photo pipeline'],
    seo: {
      title: '1-Click Social & E-Commerce Photo Pipeline | newyear.date',
      description: 'Strip EXIF, crop to social aspect ratios, and compress to WebP locally.',
    },
  },
  {
    id: 'recipe-legal-contract-redactor',
    slug: 'recipe-legal-contract-redactor',
    name: '1-Click Legal Contract Redactor',
    shortActionLabel: 'Legal Contract Redactor',
    tagline: 'Merge PDFs → Rasterized Redaction (150 DPI) → Shrink <2 MB → AES-256 Vault.',
    intentCategory: 'recipes',
    categories: ['recipes', 'pdf', 'security'],
    subGroup: 'Recipes',
    acceptedMime: ['application/pdf'],
    acceptedKinds: ['pdf'],
    workerModule: 'pdf-worker',
    defaultParams: { rasterizeDpi: 150, targetMaxKb: 2000 },
    paramSchema: [],
    xpReward: 50,
    estimatedMinutesSaved: 15,
    chainWith: [],
    wave: 1,
    featured: true,
    synonyms: ['legal redactor', 'secure contract', 'redact and compress'],
    seo: {
      title: '1-Click Legal PDF Redactor & Compressor | newyear.date',
      description: 'Permanently raster-redact sensitive PDFs and compress them for secure sharing offline.',
    },
  },
  // 7 Additional High-Utility Daily, Creator & Dev Tools (Total: 599)
  {
    id: 'cron-next-runs',
    slug: 'cron-expression-explainer',
    name: 'Cron Schedule & Next Runs Inspector',
    shortActionLabel: 'Cron Next Runs',
    tagline: 'Decode 5-field cron schedules into plain English and preview the next 5 upcoming runs locally.',
    intentCategory: 'developer',
    categories: ['developer', 'utilities'],
    subGroup: 'Inspect & Validate',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: { expression: '*/15 9-17 * * 1-5' },
    paramSchema: [{ key: 'expression', label: 'Cron Expression', type: 'text', defaultValue: '*/15 9-17 * * 1-5' }],
    xpReward: 15,
    estimatedMinutesSaved: 4,
    chainWith: ['cron-builder'],
    wave: 1,
    featured: true,
    synonyms: ['cron parser', 'cron next run', 'crontab explainer'],
    seo: {
      title: 'Cron Schedule & Next Runs Inspector | Local | newyear.date',
      description: 'Translate 5-field cron expressions into readable schedules and preview upcoming run timestamps locally.',
    },
  },
  {
    id: 'cidr-subnet-calculator',
    slug: 'cidr-subnet-calculator',
    name: 'CIDR & IPv4 Subnet Calculator',
    shortActionLabel: 'CIDR Subnet Calc',
    tagline: 'Calculate network range, broadcast IP, subnet mask, wildcard, and usable host count offline.',
    intentCategory: 'developer',
    categories: ['developer', 'security', 'utilities'],
    subGroup: 'Calculate',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: { cidr: '192.168.10.42/24' },
    paramSchema: [{ key: 'cidr', label: 'IPv4 CIDR Block', type: 'text', defaultValue: '192.168.10.42/24' }],
    xpReward: 15,
    estimatedMinutesSaved: 5,
    chainWith: ['csp-security-header-builder'],
    wave: 1,
    featured: true,
    synonyms: ['ip subnet', 'cidr calculator', 'netmask ipv4'],
    seo: {
      title: 'CIDR & IPv4 Subnet Calculator Offline | newyear.date',
      description: 'Inspect IPv4 CIDR blocks, netmasks, broadcast ranges, and usable host counts locally.',
    },
  },
  {
    id: 'reading-time-estimator',
    slug: 'reading-speaking-time-calculator',
    name: 'Reading & Speaking Time Estimator',
    shortActionLabel: 'Read & Speak Time',
    tagline: 'Measure exact reading time (225 WPM), keynote speaking duration (135 WPM), sentences, and word pacing.',
    intentCategory: 'text',
    categories: ['text', 'career'],
    subGroup: 'Calculate',
    acceptedMime: ['text/plain', 'text/markdown'],
    acceptedKinds: ['text', 'markdown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 3,
    chainWith: ['word-counter'],
    wave: 1,
    synonyms: ['speech time', 'reading time', 'podcast script timer'],
    seo: {
      title: 'Reading & Speaking Time Estimator | newyear.date',
      description: 'Estimate article reading duration and keynote speaking pace directly in your browser.',
    },
  },
  {
    id: 'csp-header-generator',
    slug: 'csp-security-header-builder',
    name: 'CSP Security Header Builder',
    shortActionLabel: 'CSP Header Builder',
    tagline: 'Generate hardened Content-Security-Policy HTTP headers and flag unsafe wildcard rules offline.',
    intentCategory: 'security',
    categories: ['security', 'developer'],
    subGroup: 'Security',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 20,
    estimatedMinutesSaved: 6,
    chainWith: ['env-validator'],
    wave: 1,
    featured: true,
    synonyms: ['content security policy', 'csp generator', 'http security headers'],
    seo: {
      title: 'Content-Security-Policy (CSP) Header Builder | newyear.date',
      description: 'Compose and audit strict HTTP Content-Security-Policy directives locally.',
    },
  },
  {
    id: 'semver-bump-checker',
    slug: 'semver-version-comparator',
    name: 'SemVer Version Bumper & Comparator',
    shortActionLabel: 'SemVer Comparator',
    tagline: 'Compare two semantic versions side-by-side and generate next patch, minor, and major release tags.',
    intentCategory: 'developer',
    categories: ['developer'],
    subGroup: 'Inspect & Validate',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 3,
    chainWith: ['json-formatter'],
    wave: 1,
    synonyms: ['semver compare', 'version bump', 'release tag calculator'],
    seo: {
      title: 'SemVer Version Bumper & Comparator | newyear.date',
      description: 'Compare semantic versions and generate next patch, minor, and major tags offline.',
    },
  },
  {
    id: 'utm-link-builder',
    slug: 'campaign-utm-link-builder',
    name: 'Campaign UTM Link Builder',
    shortActionLabel: 'UTM Link Builder',
    tagline: 'Assemble clean, URL-encoded UTM campaign tracking links locally without third-party trackers.',
    intentCategory: 'business',
    categories: ['business', 'social', 'utilities'],
    subGroup: 'Generate',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 4,
    chainWith: ['qr-generator', 'utm-cleaner'],
    wave: 1,
    synonyms: ['utm builder', 'campaign url', 'tracking link generator'],
    seo: {
      title: 'UTM Campaign Link Builder Offline | newyear.date',
      description: 'Build clean, properly encoded UTM campaign links locally in your browser.',
    },
  },
  {
    id: 'aspect-crop-calculator',
    slug: 'video-photo-aspect-calculator',
    name: 'Aspect Ratio & Export Size Calculator',
    shortActionLabel: 'Aspect Ratio Calc',
    tagline: 'Compute simplified ratios (16:9, 4:5) and lossless export dimensions for Reels, YouTube, and thumbnails.',
    intentCategory: 'design',
    categories: ['design', 'images', 'social'],
    subGroup: 'Calculate',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 4,
    chainWith: ['social-image-resizer'],
    wave: 1,
    synonyms: ['aspect ratio', '16:9 calculator', 'video dimensions'],
    seo: {
      title: 'Video & Photo Aspect Ratio Calculator | newyear.date',
      description: 'Calculate simplified aspect ratios and exact crop export dimensions locally.',
    },
  },
  // 10 High-Demand Fast-Running Local Tools (Total: 609)
  {
    id: 'passport-photo-maker',
    slug: 'passport-visa-photo-maker',
    name: 'Passport & Visa Photo Print Sheet',
    shortActionLabel: 'Passport Photo Grid',
    tagline: 'Format US 2x2 in, EU 35x45mm, or square ID cutouts and export a ready 4x6 print sheet offline.',
    intentCategory: 'images',
    categories: ['images', 'utilities'],
    subGroup: 'Convert',
    acceptedMime: ['image/jpeg', 'image/png', 'image/webp'],
    acceptedKinds: ['jpeg', 'png'],
    workerModule: 'image-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 20,
    estimatedMinutesSaved: 8,
    chainWith: ['remove-metadata'],
    wave: 1,
    featured: true,
    synonyms: ['passport photo', 'visa photo maker', '4x6 print sheet'],
    seo: {
      title: 'Free Passport & Visa Photo Print Sheet Maker | newyear.date',
      description: 'Crop and arrange passport or visa portraits onto a 4x6 print sheet strictly inside your browser.',
    },
  },
  {
    id: 'esignature-pad',
    slug: 'transparent-esignature-pad',
    name: 'Transparent E-Signature Pad',
    shortActionLabel: 'E-Signature Pad',
    tagline: 'Draw your handwritten signature smoothly with mouse or touch and export transparent PNG or vector SVG.',
    intentCategory: 'design',
    categories: ['design', 'pdf', 'utilities'],
    subGroup: 'Generate',
    acceptedMime: [],
    acceptedKinds: ['unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 5,
    chainWith: ['pdf-sign'],
    wave: 1,
    featured: true,
    synonyms: ['draw signature', 'transparent signature png', 'esign pad'],
    seo: {
      title: 'Transparent E-Signature Pad (PNG & SVG) | newyear.date',
      description: 'Sign by hand in the browser and download a clean transparent PNG or vector SVG with zero uploads.',
    },
  },
  {
    id: 'srt-subtitle-editor',
    slug: 'srt-vtt-subtitle-shifter',
    name: 'SRT & VTT Subtitle Time Shifter',
    shortActionLabel: 'Shift Subtitles',
    tagline: 'Fix out-of-sync .srt and .vtt caption files by shifting all cue timestamps forward or backward locally.',
    intentCategory: 'media',
    categories: ['media', 'text', 'utilities'],
    subGroup: 'Edit & Optimize',
    acceptedMime: ['text/plain', 'text/vtt'],
    acceptedKinds: ['text'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 6,
    chainWith: ['local-whisper-auto-subtitles'],
    wave: 1,
    featured: true,
    synonyms: ['srt sync', 'subtitle delay', 'vtt shifter'],
    seo: {
      title: 'SRT & VTT Subtitle Time Shifter | newyear.date',
      description: 'Shift subtitle timestamps forward or backward in your browser without uploading video or script files.',
    },
  },
  {
    id: 'ai-secret-scrubber',
    slug: 'ai-prompt-secret-anonymizer',
    name: 'AI Prompt & Log Secret Scrubber',
    shortActionLabel: 'Scrub Secrets & PII',
    tagline: 'Mask AWS keys, OpenAI/GitHub tokens, Bearer JWTs, IPv4 addresses, cards, and SSNs before pasting logs.',
    intentCategory: 'security',
    categories: ['security', 'developer', 'text'],
    subGroup: 'Security',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 20,
    estimatedMinutesSaved: 5,
    chainWith: ['prompt-cleaner'],
    wave: 1,
    featured: true,
    synonyms: ['redact api keys', 'scrub prompt secrets', 'anonymize logs'],
    seo: {
      title: 'AI Prompt & Log Secret Anonymizer | newyear.date',
      description: 'Strip API tokens, Bearer headers, IPs, emails, and SSNs from text strictly inside browser RAM.',
    },
  },
  {
    id: 'ssl-cert-decoder',
    slug: 'ssl-x509-certificate-decoder',
    name: 'SSL / X.509 Certificate Decoder',
    shortActionLabel: 'Decode SSL PEM',
    tagline: 'Inspect PEM Subject, Issuer, expiration countdown, serial hex, and embedded SAN hostnames locally.',
    intentCategory: 'security',
    categories: ['security', 'developer'],
    subGroup: 'Inspect & Validate',
    acceptedMime: ['text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 20,
    estimatedMinutesSaved: 5,
    chainWith: ['csp-security-header-builder'],
    wave: 1,
    featured: true,
    synonyms: ['x509 decoder', 'ssl pem viewer', 'certificate expiry check'],
    seo: {
      title: 'Offline SSL & X.509 PEM Certificate Decoder | newyear.date',
      description: 'Decode X.509 PEM SSL certificates, expiry dates, and SANs directly in your browser.',
    },
  },
  {
    id: 'bank-statement-cleaner',
    slug: 'bank-statement-csv-normalizer',
    name: 'Bank Statement CSV Normalizer',
    shortActionLabel: 'Normalize Statement CSV',
    tagline: 'Clean currency marks, unify DR/CR or parenthesized debits, standardize dates, and tally cashflow locally.',
    intentCategory: 'data',
    categories: ['data', 'business'],
    subGroup: 'Edit & Optimize',
    acceptedMime: ['text/csv', 'text/plain'],
    acceptedKinds: ['csv', 'text'],
    workerModule: 'data-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 20,
    estimatedMinutesSaved: 8,
    chainWith: ['csv-studio'],
    wave: 1,
    featured: true,
    synonyms: ['bank csv cleaner', 'normalize financial csv', 'expense cleanup'],
    seo: {
      title: 'Zero-Upload Bank Statement CSV Normalizer | newyear.date',
      description: 'Normalize transaction dates, amounts, and cashflow totals strictly on your own computer.',
    },
  },
  {
    id: 'ics-calendar-builder',
    slug: 'ics-calendar-invite-builder',
    name: '.ics Calendar Invite Builder & Reader',
    shortActionLabel: '.ics Calendar Tool',
    tagline: 'Create downloadable RFC 5545 .ics calendar invites or inspect incoming event files offline.',
    intentCategory: 'utilities',
    categories: ['utilities', 'business'],
    subGroup: 'Generate',
    acceptedMime: ['text/calendar', 'text/plain'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 4,
    chainWith: ['date-difference'],
    wave: 1,
    synonyms: ['ics generator', 'ical parser', 'calendar invite'],
    seo: {
      title: '.ics Calendar Invite Builder & Inspector | newyear.date',
      description: 'Build clean RFC 5545 .ics calendar files or inspect event invites locally.',
    },
  },
  {
    id: 'email-header-inspector',
    slug: 'email-header-spf-dkim-analyzer',
    name: 'Email Header & Auth Trace Analyzer',
    shortActionLabel: 'Analyze Email Headers',
    tagline: 'Spot From vs Return-Path domain mismatches, SPF/DKIM/DMARC verdicts, and relay hops locally.',
    intentCategory: 'security',
    categories: ['security', 'developer', 'utilities'],
    subGroup: 'Inspect & Validate',
    acceptedMime: ['text/plain', 'message/rfc822'],
    acceptedKinds: ['text', 'unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 5,
    chainWith: ['ai-prompt-secret-anonymizer'],
    wave: 1,
    synonyms: ['eml analyzer', 'spf dkim check', 'email header tracer'],
    seo: {
      title: 'Email Header & SPF/DKIM Trace Analyzer | newyear.date',
      description: 'Analyze raw email headers, relay hops, and authentication results inside browser memory.',
    },
  },
  {
    id: 'geojson-coord-converter',
    slug: 'geojson-coordinate-converter',
    name: 'GeoJSON Inspector & Coordinate Converter',
    shortActionLabel: 'GeoJSON & Coordinates',
    tagline: 'Convert DMS coordinates to Decimal Lat/Lon or summarize GeoJSON FeatureCollections into CSV locally.',
    intentCategory: 'data',
    categories: ['data', 'developer', 'utilities'],
    subGroup: 'Convert',
    acceptedMime: ['application/geo+json', 'application/json', 'text/plain'],
    acceptedKinds: ['json', 'text'],
    workerModule: 'data-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 5,
    chainWith: ['json-to-csv'],
    wave: 1,
    synonyms: ['dms to decimal', 'geojson csv', 'lat lon converter'],
    seo: {
      title: 'GeoJSON Inspector & Lat/Lon Coordinate Converter | newyear.date',
      description: 'Convert DMS and decimal coordinates or inspect GeoJSON features offline.',
    },
  },
  {
    id: 'screen-pixel-hz-tester',
    slug: 'monitor-dead-pixel-hz-tester',
    name: 'Monitor Dead Pixel & Refresh Rate Tester',
    shortActionLabel: 'Screen & Hz Test',
    tagline: 'Run fullscreen solid color checks for stuck/dead pixels alongside a live frame-rate Hz estimator.',
    intentCategory: 'utilities',
    categories: ['utilities', 'design'],
    subGroup: 'Inspect & Validate',
    acceptedMime: [],
    acceptedKinds: ['unknown'],
    workerModule: 'dev-worker',
    defaultParams: {},
    paramSchema: [],
    xpReward: 15,
    estimatedMinutesSaved: 4,
    chainWith: ['keyboard-tester'],
    wave: 1,
    synonyms: ['dead pixel test', 'monitor hz check', 'screen bleed check'],
    seo: {
      title: 'Monitor Dead Pixel & Refresh Rate (Hz) Tester | newyear.date',
      description: 'Check any display for stuck pixels, uniform greyscale, and real refresh rate Hz in the browser.',
    },
  },
];

const JELLYKIT_MANIFESTS: ToolManifest[] = [
  ...JELLYKIT_TOOLS_PART_1,
  ...JELLYKIT_TOOLS_PART_2,
].map(toManifest);

export const TOOLS_MANIFEST: ToolManifest[] = [
  ...JELLYKIT_MANIFESTS,
  ...BLUEPRINT_EXCLUSIVE_TOOLS,
];

// Index for O(1) lookup by ID or slug
const toolByIdMap = new Map<string, ToolManifest>();
for (const tool of TOOLS_MANIFEST) {
  toolByIdMap.set(tool.id, tool);
  toolByIdMap.set(tool.slug, tool);
}

// Compute live category counts across multi-tagged assignments
export const CATEGORY_COUNTS: Record<CategoryId, number> = (() => {
  const counts = {} as Record<CategoryId, number>;
  for (const cat of CATEGORIES_META) counts[cat.id] = 0;
  for (const tool of TOOLS_MANIFEST) {
    for (const cat of tool.categories) {
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
  }
  return counts;
})();

export const HUMAN_INTENT_PILLS = CATEGORIES_META.map((cat) => ({
  id: cat.id,
  label: cat.label,
  shortLabel: cat.shortLabel,
  description: cat.description,
  accent: cat.accent,
  count: CATEGORY_COUNTS[cat.id] ?? 0,
}));

export function getToolById(idOrSlug: string): ToolManifest | undefined {
  return toolByIdMap.get(idOrSlug);
}

export function getToolsByCategory(category: CategoryId | 'all'): ToolManifest[] {
  if (category === 'all') return TOOLS_MANIFEST;
  return TOOLS_MANIFEST.filter((t) => t.categories.includes(category));
}

export function getToolsForDetectedKind(kind: DetectedKind): ToolManifest[] {
  const matches = TOOLS_MANIFEST.filter((t) => t.acceptedKinds.includes(kind));
  if (matches.length === 0) return TOOLS_MANIFEST.slice(0, 6);
  // Prioritize featured & Wave 1 tools first
  return [...matches]
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)))
    .slice(0, 6);
}

export function searchTools(
  query: string,
  category: CategoryId | 'all' = 'all',
  subGroup: ToolSubGroup | 'all' = 'all',
): ToolManifest[] {
  const pool = getToolsByCategory(category).filter((t) =>
    subGroup === 'all' ? true : t.subGroup === subGroup,
  );
  const q = query.trim().toLowerCase();
  if (!q) return pool;

  const tokens = q.split(/\s+/).filter(Boolean);
  return pool
    .map((tool) => {
      const nameLower = tool.name.toLowerCase();
      const slugLower = tool.slug.toLowerCase();
      const haystack = `${nameLower} ${slugLower} ${tool.tagline.toLowerCase()} ${tool.synonyms.join(' ')}`;

      let score = 0;
      for (const token of tokens) {
        if (nameLower === token || slugLower === token) score += 30;
        else if (nameLower.startsWith(token) || slugLower.startsWith(token)) score += 16;
        else if (nameLower.includes(token)) score += 10;
        else if (slugLower.includes(token)) score += 7;
        else if (haystack.includes(token)) score += 3;
        else return { tool, score: 0 };
      }
      if (tool.featured) score += 2;
      return { tool, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.tool);
}

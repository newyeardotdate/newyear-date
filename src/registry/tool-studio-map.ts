import type { ToolManifest } from '@/registry/tools.manifest';

export type StudioFamily =
  | 'special-panel'
  | 'ocr-heavy'
  | 'bg-remover'
  | 'duckdb-studio'
  | 'pdf-studio'
  | 'design-studio'
  | 'media-studio'
  | 'word-studio'
  | 'data-studio'
  | 'calc-dev-studio';

const SPECIAL_SLUGS = new Set([
  'transparent-esignature-pad',
  'passport-visa-photo-maker',
  'monitor-dead-pixel-hz-tester',
]);

const DUCKDB_SLUGS = new Set([
  'duckdb-parquet-viewer',
  'duckdb-100mb-csv-parquet-viewer',
  'nl-to-sql-studio',
  'natural-language-sql-studio',
  'parquet-to-csv',
]);

const BG_REMOVER_SLUGS = new Set([
  'webgpu-bg-remover',
  'webgpu-ai-background-remover',
  'remove-background',
  'remove-white-background',
  'green-screen-remover',
  'signature-extractor',
]);

const WORKER_FAST_IMAGE_SLUGS = new Set([
  'heic-to-jpg',
  'heic-avif-codec-suite',
  'nextgen-avif-mozjpeg-codec-suite',
  'image-compress',
  'image-convert',
  'image-resize',
  'image-optimizer',
  'remove-metadata',
  'exif-remover',
  'jpg-to-png',
  'png-to-jpg',
  'jpg-to-webp',
  'png-to-webp',
  'webp-to-jpg',
  'webp-to-png',
  'avif-to-jpg',
  'avif-to-png',
  'bmp-to-png',
  'gif-to-png',
  'batch-images',
  'batch-resize',
  'batch-convert',
  'batch-compress',
  'batch-crop',
  'batch-rotate',
  'social-image-resizer',
  'images-to-pdf',
  'recipe-web-ready-image-pack',
  'recipe-social-photo-pack',
]);

const WORD_PDF_AND_BUSINESS_SLUGS = new Set([
  'text-to-pdf',
  'markdown-to-pdf',
  'html-to-pdf',
  'latex-editor',
  'docx-to-pdf',
  'pptx-to-pdf',
  'epub-to-pdf',
  'invoice-generator',
  'receipt-generator',
  'quote-generator',
  'bill-generator',
  'expense-report',
  'packing-slip',
  'purchase-order',
  'proforma-invoice',
  'credit-note',
  'pdf-word-counter',
  'pdf-to-text',
  'pdf-to-html',
  'text-redactor',
  'prompt-cleaner',
  'ai-token-counter',
  'social-character-counter',
  'caption-formatter',
  'line-break-formatter',
  'hashtag-formatter',
  'thread-splitter',
  'ats-resume-checker',
  'resume-bullet-scorer',
  'cover-letter-word-audit',
  'recipe-clean-text-pipeline',
  'local-llm-rag-pipeline-planner',
  'local-rag-pipeline-planner',
]);

const MEDIA_EXTRA_SLUGS = new Set([
  'tone-generator',
  'noise-generator',
  'metronome',
  'text-to-speech-local',
  'happy-birthday-video-maker',
  'seamless-video-loop-maker',
  'whisper-auto-subtitles',
  'local-whisper-auto-subtitles',
  'prompt-to-ffmpeg-planner',
  'prompt-to-ffmpeg-clip-planner',
  'gif-maker',
  'gif-frames',
  'webcam-photo',
  'srt-vtt-subtitle-shifter',
]);

const CSS_DESIGN_CALC_SLUGS = new Set([
  'contrast-checker',
  'wcag-contrast-matrix',
  'tailwind-color-shades',
  'css-grid-builder',
  'css-shadow',
  'text-shadow-generator',
  'border-radius',
  'type-scale',
  'font-pairing',
  'font-inspector',
  'spacing-calculator',
  'glassmorphism-generator',
  'neumorphism-generator',
  'neo-brutalism-generator',
  'css-button-generator',
  'css-blob-generator',
  'css-noise-generator',
  'css-pattern-generator',
  'clamp-generator',
  'responsive-font-calculator',
  'px-to-rem',
  'viewport-calculator',
  'grid-calculator',
  'golden-ratio',
  'aspect-ratio',
  'dpi-calculator',
  'color-tools',
  'css-formatter',
  'css-minifier',
  'css-playground',
  'svg-to-jsx',
]);

/**
 * Deterministic studio classifier covering 100% of the 609 tools in TOOLS_MANIFEST.
 * Visual PDF & Image tools route to real canvas editors; Audio/Video route to MediaStudio;
 * Business/Writing/Markdown route to WordStudio; Data/Archives route to DataStudio;
 * Calculators, Converters, CSS Visualizers & Dev/Crypto tools route to CalcDevStudio.
 */
export function resolveStudioFamily(tool: ToolManifest): StudioFamily {
  const s = tool.slug;
  const id = tool.id;

  if (SPECIAL_SLUGS.has(s) || SPECIAL_SLUGS.has(id)) return 'special-panel';
  if (id === 'offline-pdf-ocr' || s === 'offline-pdf-ocr' || id.includes('ocr')) return 'ocr-heavy';
  if (BG_REMOVER_SLUGS.has(s) || BG_REMOVER_SLUGS.has(id)) return 'bg-remover';
  if (DUCKDB_SLUGS.has(s) || DUCKDB_SLUGS.has(id)) return 'duckdb-studio';

  if (MEDIA_EXTRA_SLUGS.has(s) || MEDIA_EXTRA_SLUGS.has(id) || tool.intentCategory === 'media' || s.startsWith('audio-') || s.startsWith('video-')) {
    return 'media-studio';
  }

  if (WORD_PDF_AND_BUSINESS_SLUGS.has(s) || WORD_PDF_AND_BUSINESS_SLUGS.has(id) || tool.intentCategory === 'text' || tool.intentCategory === 'career') {
    return 'word-studio';
  }

  // Visual PDF Studio handles interactive signing, editing, annotating, redacting, merging, splitting, rotating, organizing, compressing, watermarking, inspecting & page->image
  if (
    s.startsWith('pdf-') ||
    s === 'compress-pdf-under-200kb' ||
    s === 'recipe-legal-contract-redactor' ||
    (tool.intentCategory === 'pdf' && !WORD_PDF_AND_BUSINESS_SLUGS.has(s))
  ) {
    return 'pdf-studio';
  }

  // CSS/Calculator utilities inside Design stay crisp in Calc & Dev Studio
  if (CSS_DESIGN_CALC_SLUGS.has(s) || CSS_DESIGN_CALC_SLUGS.has(id)) {
    return 'calc-dev-studio';
  }

  // Canva + PhotoQuill Visual Design Studio (all image manipulation, filters, frames, mockups, posters, social graphics, SVG visuals, favicons)
  if (
    !WORKER_FAST_IMAGE_SLUGS.has(s) &&
    (tool.intentCategory === 'images' ||
      tool.intentCategory === 'design' ||
      s.includes('image') ||
      s.includes('photo') ||
      s.includes('screenshot') ||
      s.includes('mockup') ||
      s.includes('frame') ||
      s.includes('poster') ||
      s.includes('meme') ||
      s.includes('favicon') ||
      s.includes('app-icon') ||
      s.includes('svg-') ||
      s.includes('color-extractor') ||
      s.includes('color-blindness') ||
      s.includes('duotone') ||
      s.includes('vignette') ||
      s.includes('halftone') ||
      s.includes('film-grain') ||
      s.includes('emboss') ||
      s.includes('edge-detection') ||
      s.includes('blur') ||
      s.includes('sharpen') ||
      s.includes('grayscale') ||
      s.includes('sepia') ||
      s.includes('invert') ||
      s.includes('pixel-art') ||
      s.includes('rounded-corners') ||
      s.includes('circle-crop') ||
      s.includes('contact-sheet') ||
      s.includes('sprite-sheet') ||
      s.includes('code-to-image') ||
      s.includes('background-generator') ||
      s.includes('mesh-gradient') ||
      s.includes('pattern-generator') ||
      s.includes('noise-texture') ||
      s.includes('watermark-remover'))
  ) {
    return 'design-studio';
  }

  if (
    tool.intentCategory === 'data' ||
    tool.intentCategory === 'files' ||
    s === 'xlsx-to-pdf' ||
    s === 'recipe-dev-json-pipeline' ||
    s.startsWith('csv-') ||
    s.startsWith('json-') ||
    s.startsWith('tsv-') ||
    s.startsWith('yaml-') ||
    s.startsWith('xml-') ||
    s.startsWith('toml-') ||
    s.startsWith('zip-') ||
    s === 'har-analyzer' ||
    s === 'batch-rename' ||
    s === 'duplicate-files' ||
    s === 'folder-inspector' ||
    s === 'file-inspector' ||
    s === 'file-type-detector' ||
    s === 'file-size-analyzer' ||
    s === 'file-compare' ||
    s === 'hex-viewer' ||
    s === 'mock-data-generator' ||
    s === 'mock-json' ||
    s === 'mock-csv' ||
    s === 'markdown-table-generator' ||
    s === 'bank-statement-csv-normalizer'
  ) {
    return 'data-studio';
  }

  // Note: fast worker-batch image converters (`heic-to-jpg`, `image-compress`, `images-to-pdf`, etc.) fall under `'design-studio'` ONLY if interactive visual editing is wanted, OR stay in existing fast worker panel when in WORKER_FAST_IMAGE_SLUGS!
  if (WORKER_FAST_IMAGE_SLUGS.has(s) || WORKER_FAST_IMAGE_SLUGS.has(id)) {
    return s === 'images-to-pdf' || s.startsWith('batch-') || s === 'heic-to-jpg' || s.includes('compress') || s.includes('resize') || s.includes('-to-') || s === 'remove-metadata' || s === 'exif-remover'
      ? 'calc-dev-studio' // Handled cleanly by existing fast Worker panel in ToolWorkbench when WORKER_SUPPORTED_IDS matches!
      : 'design-studio';
  }

  return 'calc-dev-studio';
}

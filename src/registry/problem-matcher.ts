import {
  getToolById,
  searchTools,
  type CategoryId,
  type ToolManifest,
} from '@/registry/tools.manifest';

export interface StarterPackDef {
  id: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  toolIds: string[];
}

export const STARTER_PACKS: StarterPackDef[] = [
  {
    id: 'pack-job',
    title: 'Job Application Pack',
    subtitle: 'Combine PDFs, shrink under 200KB, and check your resume.',
    category: 'pdf',
    toolIds: ['pdf-merge', 'pdf-target-size-shrink', 'ats-resume-checker', 'cover-letter-word-audit'],
  },
  {
    id: 'pack-social',
    title: 'Social & Creator Pack',
    subtitle: 'Remove photo backgrounds, crop for Instagram/YouTube, make GIFs.',
    category: 'images',
    toolIds: ['webgpu-bg-remover', 'social-image-resizer', 'add-caption', 'gif-maker'],
  },
  {
    id: 'pack-business',
    title: 'Small Business Pack',
    subtitle: 'Create invoices, receipts, profit margins, and business QR codes.',
    category: 'business',
    toolIds: ['invoice-generator', 'receipt-generator', 'profit-margin', 'vcard-qr'],
  },
  {
    id: 'pack-privacy',
    title: 'Privacy & Clean-up Pack',
    subtitle: 'Strip photo GPS data, black out PDFs, lock files with passwords.',
    category: 'security',
    toolIds: ['remove-metadata', 'pdf-redact', 'encrypt-file', 'url-cleaner'],
  },
  {
    id: 'pack-student',
    title: 'Student & Study Pack',
    subtitle: 'Count words, turn Excel into PDF, write notes, and focus timer.',
    category: 'text',
    toolIds: ['word-counter', 'xlsx-to-pdf', 'markdown-to-pdf', 'pomodoro-timer'],
  },
];

const PLAIN_PHRASE_RULES: { keywords: string[]; toolIds: string[] }[] = [
  { keywords: ['too big', 'smaller', 'email pdf', 'upload limit', 'reduce size'], toolIds: ['pdf-target-size-shrink', 'pdf-compress', 'image-compress'] },
  { keywords: ['combine pdf', 'join pdf', 'put pdf together'], toolIds: ['pdf-merge'] },
  { keywords: ['iphone photo', 'heic', 'open on windows', 'apple photo'], toolIds: ['heic-to-jpg', 'image-convert'] },
  { keywords: ['blur face', 'hide name', 'censor', 'black out'], toolIds: ['image-redact', 'pdf-redact', 'text-redactor'] },
  { keywords: ['location', 'gps', 'camera info', 'strip exif'], toolIds: ['remove-metadata', 'pdf-remove-metadata'] },
  { keywords: ['background', 'transparent', 'cutout'], toolIds: ['webgpu-bg-remover', 'remove-background', 'remove-white-background'] },
  { keywords: ['excel', 'spreadsheet', 'table'], toolIds: ['xlsx-to-pdf', 'csv-studio', 'csv-cleaner'] },
  { keywords: ['wifi', 'qr', 'barcode'], toolIds: ['wifi-qr', 'qr-generator', 'vcard-qr'] },
  { keywords: ['invoice', 'bill', 'receipt'], toolIds: ['invoice-generator', 'receipt-generator', 'quote-generator'] },
  { keywords: ['lock', 'password', 'secret', 'encrypt'], toolIds: ['encrypt-file', 'pdf-protect', 'password-generator'] },
  { keywords: ['whatsapp', 'discord', 'video size', 'shrink video'], toolIds: ['video-compress', 'video-trim'] },
  {
    keywords: ['smallpdf', 'ilovepdf', 'pdf24', 'adobe', 'stirling pdf', 'no upload pdf'],
    toolIds: ['pdf-compress', 'pdf-merge', 'pdf-target-size-shrink', 'offline-pdf-ocr'],
  },
  {
    keywords: ['remove.bg', 'removebg', 'cutout', 'photopea', 'tinypng', 'squoosh', 'avif'],
    toolIds: ['webgpu-ai-background-remover', 'nextgen-avif-mozjpeg-codec-suite', 'image-compress'],
  },
  {
    keywords: ['chatpdf', 'notebooklm', 'anythingllm', 'pinecone', 'vectara', 'ragie', 'raas', 'local rag', 'ollama', 'lm studio', 'webllm', 'qwen', 'llama'],
    toolIds: ['local-llm-rag-pipeline-planner', 'ai-prompt-secret-anonymizer', 'offline-pdf-ocr'],
  },
  {
    keywords: ['cloudconvert', 'ffmpeg', 'whisper', 'subtitles', 'transcode'],
    toolIds: ['prompt-to-ffmpeg-clip-planner', 'local-whisper-auto-subtitles', 'heic-to-jpg'],
  },
  {
    keywords: ['it-tools', 'cyberchef', 'parquet', 'duckdb', 'snowflake', 'sql csv', 'zod'],
    toolIds: ['duckdb-100mb-csv-parquet-viewer', 'natural-language-sql-studio', 'json-to-zod-schema-generator', 'json-formatter'],
  },
];

/**
 * Matches everyday non-technical phrases alongside standard keyword search.
 */
export function smartSearchForBeginners(query: string): ToolManifest[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const boostedIds: string[] = [];
  for (const rule of PLAIN_PHRASE_RULES) {
    if (rule.keywords.some((kw) => q.includes(kw) || kw.includes(q))) {
      for (const id of rule.toolIds) {
        if (!boostedIds.includes(id)) boostedIds.push(id);
      }
    }
  }

  const boostedTools = boostedIds
    .map((id) => getToolById(id))
    .filter((t): t is ToolManifest => Boolean(t));

  const keywordMatches = searchTools(query);
  const seen = new Set(boostedTools.map((t) => t.id));
  for (const m of keywordMatches) {
    if (!seen.has(m.id)) {
      boostedTools.push(m);
      seen.add(m.id);
    }
  }
  return boostedTools.slice(0, 10);
}

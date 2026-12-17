import type { DetectedKind } from '@/registry/tools.manifest';

export interface MagicSniffResult {
  kind: DetectedKind;
  mime: string;
  label: string;
  confidence: 'magic-bytes' | 'text-heuristic' | 'extension-fallback';
  signatureHex: string;
  detectionMs: number;
  byteLength: number;
  previewSummary?: string;
}

function toHex(bytes: Uint8Array, length = 12): string {
  return Array.from(bytes.slice(0, length))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

function asciiAt(bytes: Uint8Array, start: number, len: number): string {
  if (bytes.length < start + len) return '';
  let out = '';
  for (let i = start; i < start + len; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function matchPrefix(bytes: Uint8Array, pattern: number[], offset = 0): boolean {
  if (bytes.length < offset + pattern.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    if (bytes[offset + i] !== pattern[i]) return false;
  }
  return true;
}

/**
 * Slices strictly the first 64 bytes of any File/Blob and detects true binary
 * headers in < 5ms regardless of filename extension (Blueprint Point 25).
 */
export async function sniffFileMagicBytes(file: File): Promise<MagicSniffResult> {
  const t0 = performance.now();
  const slice = await file.slice(0, 64).arrayBuffer();
  const bytes = new Uint8Array(slice);
  const signatureHex = toHex(bytes);

  const finish = (
    kind: DetectedKind,
    mime: string,
    label: string,
    confidence: MagicSniffResult['confidence'] = 'magic-bytes',
    previewSummary?: string,
  ): MagicSniffResult => ({
    kind,
    mime,
    label,
    confidence,
    signatureHex,
    detectionMs: Number((performance.now() - t0).toFixed(2)),
    byteLength: file.size,
    previewSummary,
  });

  // %PDF-
  if (matchPrefix(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return finish('pdf', 'application/pdf', 'PDF Document');
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (matchPrefix(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return finish('png', 'image/png', 'PNG Image');
  }

  // JPEG: FF D8 FF
  if (matchPrefix(bytes, [0xff, 0xd8, 0xff])) {
    return finish('jpeg', 'image/jpeg', 'JPEG Image');
  }

  // GIF87a / GIF89a
  if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    return finish('gif', 'image/gif', 'GIF Animation');
  }

  // RIFF....WEBP or RIFF....WAVE
  if (asciiAt(bytes, 0, 4) === 'RIFF') {
    const fourcc = asciiAt(bytes, 8, 4);
    if (fourcc === 'WEBP') return finish('webp', 'image/webp', 'WebP Image');
    if (fourcc === 'WAVE') return finish('wav', 'audio/wav', 'WAV Audio');
  }

  // ISO Base Media File Format (ftyp at offset 4): HEIC / MP4 / MOV
  if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).toLowerCase();
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return finish('heic', 'image/heic', 'Apple HEIC Photo');
    }
    if (['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'm4v ', 'qt  '].includes(brand)) {
      return finish('mp4', 'video/mp4', 'MP4 / QuickTime Video');
    }
  }

  // Matroska / WebM EBML header: 1A 45 DF A3
  if (matchPrefix(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return finish('webm', 'video/webm', 'WebM Video');
  }

  // MP3 ID3 or frame sync
  if (asciiAt(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
    return finish('mp3', 'audio/mpeg', 'MP3 Audio');
  }

  // Apache Parquet: PAR1
  if (asciiAt(bytes, 0, 4) === 'PAR1') {
    return finish('parquet', 'application/vnd.apache.parquet', 'Apache Parquet Dataset');
  }

  // ZIP / Office OpenXML: PK\x03\x04
  if (matchPrefix(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    return finish('zip', 'application/zip', 'ZIP Archive');
  }

  // Text-based formats (inspect small head slice only)
  const textSlice = await file.slice(0, 4096).text();
  const textDetected = sniffRawText(textSlice, file.name);
  if (textDetected.kind !== 'unknown') {
    return {
      ...textDetected,
      signatureHex,
      byteLength: file.size,
      detectionMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  // Extension fallback only when binary & text heuristics are inconclusive
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'csv') return finish('csv', 'text/csv', 'CSV Dataset', 'extension-fallback');
  if (ext === 'json') return finish('json', 'application/json', 'JSON Data', 'extension-fallback');
  if (ext === 'heic' || ext === 'heif') return finish('heic', 'image/heic', 'HEIC Photo', 'extension-fallback');

  return finish('unknown', file.type || 'application/octet-stream', 'Binary File', 'extension-fallback');
}

/**
 * Inspects pasted clipboard strings or small UTF-8 file samples (< 2ms).
 */
export function sniffRawText(raw: string, fileName = ''): MagicSniffResult {
  const t0 = performance.now();
  const trimmed = raw.trim();
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

  const makeResult = (
    kind: DetectedKind,
    mime: string,
    label: string,
    previewSummary?: string,
  ): MagicSniffResult => ({
    kind,
    mime,
    label,
    confidence: 'text-heuristic',
    signatureHex: 'UTF-8',
    detectionMs: Number((performance.now() - t0).toFixed(2)),
    byteLength: new Blob([raw]).size,
    previewSummary,
  });

  if (!trimmed) return makeResult('unknown', 'text/plain', 'Empty Input');

  // JWT: three base64url segments separated by dots, header starts with eyJ
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(trimmed)) {
    return makeResult('jwt', 'application/jwt', 'JSON Web Token (JWT)', `${trimmed.slice(0, 28)}...`);
  }

  // URL
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return makeResult('url', 'text/uri-list', 'URL / Web Link', trimmed);
  }

  // JSON object or array
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed);
      return makeResult('json', 'application/json', 'JSON Payload', `${trimmed.length} chars`);
    } catch {
      // fall through
    }
  }

  // CSV detection (at least 2 lines with consistent comma/tab counts)
  const lines = trimmed.split(/\r?\n/).filter(Boolean).slice(0, 6);
  if (ext === 'csv' || (lines.length >= 2 && lines[0].includes(',') && lines[1].includes(','))) {
    const cols0 = lines[0].split(',').length;
    const cols1 = lines[1]?.split(',').length ?? 0;
    if (cols0 >= 2 && cols0 === cols1) {
      return makeResult('csv', 'text/csv', `CSV Table (${cols0} columns)`, lines[0].slice(0, 80));
    }
  }

  // YAML frontmatter or key: value pairs
  if (ext === 'yml' || ext === 'yaml' || (/^[a-zA-Z0-9_-]+:\s+.+/m.test(trimmed) && lines.length >= 2)) {
    return makeResult('yaml', 'text/yaml', 'YAML Document');
  }

  // Markdown
  if (ext === 'md' || /^#{1,3}\s+.+/m.test(trimmed)) {
    return makeResult('markdown', 'text/markdown', 'Markdown Document');
  }

  return makeResult('text', 'text/plain', 'Plain Text', `${trimmed.length} chars`);
}

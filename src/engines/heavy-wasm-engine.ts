// Step 4 — Lazy-loaded Heavyweight WASM & WebGPU Local Engines
// Every runtime (Tesseract.js, ONNX/Transformers RMBG + Whisper, FFmpeg.wasm, DuckDB-WASM)
// loads strictly on demand so initial page loads stay fast and under Cloudflare Pages' 25 MiB cap.

import { sanitizeDownloadFilename, sanitizeSqlIdentifier } from '@/utils/sanitize';

export interface HeavyProgress {
  stage: string;
  progress?: number; // 0..100
}

export type HeavyProgressCb = (info: HeavyProgress) => void;

function getR2BaseUrl(): string | null {
  const raw = (import.meta as unknown as { env?: { PUBLIC_R2_MODELS_URL?: string } })?.env
    ?.PUBLIC_R2_MODELS_URL;
  return raw && raw.trim() ? raw.trim().replace(/\/+$/, '') : null;
}

function replaceExt(name: string, nextExt: string): string {
  const safe = sanitizeDownloadFilename(name, 'newyear-file');
  const base = safe.replace(/\.[^.]+$/, '');
  return `${base}.${nextExt}`;
}

/* -------------------------------------------------------------------------- */
/* 1. Tesseract.js Offline OCR (Images & Scanned/Digital PDFs)                 */
/* -------------------------------------------------------------------------- */

export interface OcrOutputResult {
  text: string;
  confidence: number;
  pagesProcessed: number;
  searchablePdfBytes?: Uint8Array;
  outputFileName: string;
}

/** Extract embedded JPEG streams from a PDF byte buffer so scanned PDFs can be OCR'd without pdfjs bloat. */
function extractEmbeddedJpegsFromPdf(pdfBytes: Uint8Array): Blob[] {
  const blobs: Blob[] = [];
  let i = 0;
  while (i < pdfBytes.length - 4 && blobs.length < 20) {
    // JPEG SOI: FF D8 FF
    if (pdfBytes[i] === 0xff && pdfBytes[i + 1] === 0xd8 && pdfBytes[i + 2] === 0xff) {
      let j = i + 3;
      while (j < pdfBytes.length - 1) {
        if (pdfBytes[j] === 0xff && pdfBytes[j + 1] === 0xd9) {
          const slice = pdfBytes.slice(i, j + 2);
          if (slice.byteLength > 1024) {
            blobs.push(new Blob([slice], { type: 'image/jpeg' }));
          }
          i = j + 2;
          break;
        }
        j += 1;
      }
      if (j >= pdfBytes.length - 1) break;
    } else {
      i += 1;
    }
  }
  return blobs;
}

function extractPdfLiteralTextFallback(pdfBytes: Uint8Array): string {
  const raw = new TextDecoder('latin1').decode(pdfBytes.subarray(0, Math.min(pdfBytes.length, 2 * 1024 * 1024)));
  const matches = raw.match(/\(([^()\\]{2,140})\)/g) ?? [];
  return matches
    .map((m) => m.slice(1, -1).replace(/[^\x20-\x7E]/g, ' ').trim())
    .filter((s) => /[a-zA-Z0-9]{2,}/.test(s))
    .join(' ');
}

export async function runLocalTesseractOcr(
  file: File,
  options: { language?: string; generateSearchablePdf?: boolean } = {},
  onProgress?: HeavyProgressCb,
): Promise<OcrOutputResult> {
  const lang = options.language || 'eng';
  onProgress?.({ stage: `Loading Tesseract.js WASM (${lang})...`, progress: 5 });

  const Tesseract = await import('tesseract.js');
  const r2Base = getR2BaseUrl();

  const worker = await Tesseract.createWorker(lang, 1, {
    ...(r2Base ? { langPath: `${r2Base}/tessdata` } : {}),
    logger: (m) => {
      if (typeof m.progress === 'number') {
        onProgress?.({
          stage: m.status ? `OCR: ${m.status}` : 'Recognizing text...',
          progress: Math.round(m.progress * 100),
        });
      }
    },
  });

  try {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      const pdfBytes = new Uint8Array(await file.arrayBuffer());
      const embeddedImages = extractEmbeddedJpegsFromPdf(pdfBytes);
      if (embeddedImages.length === 0) {
        const textOnly = extractPdfLiteralTextFallback(pdfBytes);
        onProgress?.({ stage: 'Extracted digital PDF text runs', progress: 100 });
        return {
          text:
            textOnly ||
            'No embedded raster scan images found in this PDF. Export a page as PNG/JPG or use a scanned PDF with JPEG streams for pixel OCR.',
          confidence: textOnly ? 98 : 0,
          pagesProcessed: 1,
          outputFileName: replaceExt(file.name, 'ocr.txt'),
        };
      }

      const pageTexts: string[] = [];
      let totalConf = 0;
      for (let idx = 0; idx < embeddedImages.length; idx++) {
        onProgress?.({
          stage: `OCR page image ${idx + 1}/${embeddedImages.length}...`,
          progress: Math.round((idx / embeddedImages.length) * 90),
        });
        const res = await worker.recognize(embeddedImages[idx]);
        pageTexts.push(`--- Scan Image ${idx + 1} ---\n${res.data.text.trim()}`);
        totalConf += res.data.confidence || 0;
      }

      return {
        text: pageTexts.join('\n\n'),
        confidence: Math.round(totalConf / embeddedImages.length),
        pagesProcessed: embeddedImages.length,
        outputFileName: replaceExt(file.name, 'ocr.txt'),
      };
    }

    const res = await worker.recognize(
      file,
      {},
      { text: true, pdf: Boolean(options.generateSearchablePdf) },
    );
    const pdfArr = (res.data as unknown as { pdf?: number[] | Uint8Array }).pdf;
    const searchablePdfBytes = pdfArr
      ? pdfArr instanceof Uint8Array
        ? pdfArr
        : Uint8Array.from(pdfArr)
      : undefined;

    onProgress?.({ stage: 'OCR complete', progress: 100 });
    return {
      text: res.data.text.trim(),
      confidence: Math.round(res.data.confidence || 0),
      pagesProcessed: 1,
      searchablePdfBytes,
      outputFileName: searchablePdfBytes
        ? replaceExt(file.name, 'searchable.pdf')
        : replaceExt(file.name, 'ocr.txt'),
    };
  } finally {
    await worker.terminate();
  }
}

/* -------------------------------------------------------------------------- */
/* 2. WebGPU / ONNX AI Background Removal (briaai/RMBG-1.4 via Transformers)   */
/* -------------------------------------------------------------------------- */

export interface BgRemovalResult {
  blob: Blob;
  width: number;
  height: number;
  engineUsed: 'webgpu-rmbg' | 'wasm-rmbg' | 'local-chroma-fallback';
}

export async function runWebGpuBgRemoval(
  file: File,
  options: { useNeuralModel?: boolean } = {},
  onProgress?: HeavyProgressCb,
): Promise<BgRemovalResult> {
  const bmp = await createImageBitmap(file);
  const width = bmp.width;
  const height = bmp.height;

  if (options.useNeuralModel !== false) {
    try {
      onProgress?.({ stage: 'Initializing ONNX / WebGPU segmentation model...', progress: 10 });
      const transformers = await import('@huggingface/transformers');
      transformers.env.allowLocalModels = false;
      const r2Base = getR2BaseUrl();
      const onnxWasm = (transformers.env.backends as { onnx?: { wasm?: { wasmPaths?: string } } })
        ?.onnx?.wasm;
      if (onnxWasm && r2Base) {
        onnxWasm.wasmPaths = `${r2Base}/onnx/`;
      }

      const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator && Boolean(navigator.gpu);
      const device = hasWebGpu ? 'webgpu' : 'wasm';

      const segmenter = await (transformers.pipeline as unknown as (
        task: string,
        model: string,
        opts: Record<string, unknown>,
      ) => Promise<(input: unknown) => Promise<unknown>>)(
        'background-removal',
        'briaai/RMBG-1.4',
        {
          device,
          dtype: 'q8',
          progress_callback: (info: { progress?: number; file?: string }) => {
            if (typeof info?.progress === 'number') {
              onProgress?.({
                stage: `Loading ${info.file || 'RMBG-1.4'} (${Math.round(info.progress)}%)`,
                progress: Math.min(90, Math.round(info.progress)),
              });
            }
          },
        },
      );

      onProgress?.({ stage: `Segmenting subject via ${device.toUpperCase()}...`, progress: 92 });
      const url = URL.createObjectURL(file);
      try {
        const result = (await segmenter(url)) as Array<{ toBlob?: () => Promise<Blob>; data?: Uint8ClampedArray; width?: number; height?: number }> | { toBlob?: () => Promise<Blob> };
        const first = Array.isArray(result) ? result[0] : result;
        if (first && typeof first.toBlob === 'function') {
          const blob = await first.toBlob();
          bmp.close();
          onProgress?.({ stage: 'Neural cutout ready', progress: 100 });
          return {
            blob,
            width,
            height,
            engineUsed: hasWebGpu ? 'webgpu-rmbg' : 'wasm-rmbg',
          };
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      onProgress?.({ stage: 'Neural model unavailable offline — using instant local cutout...', progress: 60 });
    }
  }

  // Instant local fallback (0 external requests)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bmp.close();
    throw new Error('2D canvas unavailable.');
  }
  ctx.drawImage(bmp, 0, 0);
  bmp.close();

  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  for (let i = 0; i < data.length; i += 4) {
    const dist = Math.abs(data[i] - bgR) + Math.abs(data[i + 1] - bgG) + Math.abs(data[i + 2] - bgB);
    const isNearWhite = data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
    if (dist < 92 || isNearWhite) {
      data[i + 3] = 0;
    }
  }
  ctx.putImageData(img, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'),
  );
  onProgress?.({ stage: 'Cutout complete', progress: 100 });
  return { blob, width, height, engineUsed: 'local-chroma-fallback' };
}

/* -------------------------------------------------------------------------- */
/* 3. FFmpeg.wasm + NL-to-FFmpeg Clip Planner                                 */
/* -------------------------------------------------------------------------- */

export interface FfmpegPlannedCommand {
  args: string[];
  outputName: string;
  outputMime: string;
  summary: string;
}

function parseTimestampToSeconds(ts: string): string {
  const parts = ts.split(':').map(Number);
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
    return String(parts[0] * 60 + parts[1]);
  }
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return String(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  return ts;
}

export function parseNaturalLanguageToFfmpegPlan(
  instruction: string,
  inputName: string,
): FfmpegPlannedCommand {
  const q = instruction.toLowerCase();
  const safeInput = 'input' + (inputName.match(/\.[a-z0-9]+$/i)?.[0] || '.mp4');
  const args: string[] = [];
  const summaryParts: string[] = [];

  // Trim window: "cut 0:05 to 0:22" or "trim 5 to 20"
  const rangeMatch = q.match(/(?:cut|trim|from)\s+(\d+(?::\d{2}){0,2})\s+(?:to|-)\s+(\d+(?::\d{2}){0,2})/);
  if (rangeMatch) {
    args.push('-ss', parseTimestampToSeconds(rangeMatch[1]), '-to', parseTimestampToSeconds(rangeMatch[2]));
    summaryParts.push(`Trim ${rangeMatch[1]} -> ${rangeMatch[2]}`);
  }

  args.push('-i', safeInput);

  if (/\b(mp3|extract audio|audio only)\b/.test(q)) {
    args.push('-vn', '-acodec', 'libmp3lame', '-b:a', '192k', 'output.mp3');
    summaryParts.push('Extract 192kbps MP3');
    return {
      args,
      outputName: replaceExt(inputName, 'mp3'),
      outputMime: 'audio/mpeg',
      summary: summaryParts.join(' · '),
    };
  }

  if (/\b(wav)\b/.test(q)) {
    args.push('-vn', '-acodec', 'pcm_s16le', 'output.wav');
    summaryParts.push('Extract PCM WAV');
    return {
      args,
      outputName: replaceExt(inputName, 'wav'),
      outputMime: 'audio/wav',
      summary: summaryParts.join(' · '),
    };
  }

  if (/\b(gif|loop)\b/.test(q)) {
    const fpsMatch = q.match(/(\d+)\s*fps/);
    const fps = fpsMatch ? Math.min(30, Math.max(5, Number(fpsMatch[1]))) : 12;
    args.push('-vf', `fps=${fps},scale=480:-1:flags=lanczos`, '-loop', '0', 'output.gif');
    summaryParts.push(`Animated GIF (${fps} fps)`);
    return {
      args,
      outputName: replaceExt(inputName, 'gif'),
      outputMime: 'image/gif',
      summary: summaryParts.join(' · '),
    };
  }

  const vfFilters: string[] = [];
  if (/\b(9:16|vertical|reels|shorts)\b/.test(q)) {
    vfFilters.push('crop=ih*9/16:ih');
    summaryParts.push('Crop 9:16 vertical');
  } else if (/\b(1:1|square)\b/.test(q)) {
    vfFilters.push('crop=min(iw\\,ih):min(iw\\,ih)');
    summaryParts.push('Crop 1:1 square');
  }

  if (/\b(720p)\b/.test(q)) {
    vfFilters.push('scale=-2:720');
    summaryParts.push('Scale 720p');
  } else if (/\b(480p)\b/.test(q)) {
    vfFilters.push('scale=-2:480');
    summaryParts.push('Scale 480p');
  }

  if (vfFilters.length > 0) {
    args.push('-vf', vfFilters.join(','));
  }

  if (/\b(mute|no audio|remove audio)\b/.test(q)) {
    args.push('-an');
    summaryParts.push('Remove audio track');
  }

  args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', 'output.mp4');
  if (summaryParts.length === 0) summaryParts.push('Compress MP4 (CRF 28)');

  return {
    args,
    outputName: replaceExt(inputName, 'edited.mp4'),
    outputMime: 'video/mp4',
    summary: summaryParts.join(' · '),
  };
}

let ffmpegSingleton: import('@ffmpeg/ffmpeg').FFmpeg | null = null;

export async function runFfmpegWasmTask(
  file: File,
  instruction: string,
  onProgress?: HeavyProgressCb,
): Promise<{ file: File; commandPreview: string; summary: string }> {
  const plan = parseNaturalLanguageToFfmpegPlan(instruction, file.name);
  onProgress?.({ stage: 'Loading FFmpeg.wasm core...', progress: 5 });

  const [{ FFmpeg }, { fetchFile, toBlobURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/util'),
  ]);

  if (!ffmpegSingleton) {
    ffmpegSingleton = new FFmpeg();
  }
  const ff = ffmpegSingleton;

  const progressHandler = ({ progress }: { progress: number }) => {
    onProgress?.({
      stage: `Transcoding locally (${Math.min(99, Math.round(progress * 100))}%)...`,
      progress: Math.min(99, Math.max(10, Math.round(progress * 100))),
    });
  };
  ff.on('progress', progressHandler);

  try {
    if (!ff.loaded) {
      const r2Base = getR2BaseUrl();
      const baseUrl = r2Base ? `${r2Base}/ffmpeg` : 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';
      await ff.load({
        coreURL: await toBlobURL(`${baseUrl}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseUrl}/ffmpeg-core.wasm`, 'application/wasm'),
      });
    }

    const safeInput = plan.args[plan.args.indexOf('-i') + 1] || 'input.mp4';
    const outInternalName = plan.args[plan.args.length - 1] || 'output.mp4';

    onProgress?.({ stage: 'Mounting media into WASM virtual FS...', progress: 15 });
    await ff.writeFile(safeInput, await fetchFile(file));

    try {
      const exitCode = await ff.exec(plan.args);
      if (exitCode !== 0) {
        throw new Error(`FFmpeg exited with status ${exitCode}`);
      }

      const data = await ff.readFile(outInternalName);
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const outFile = new File([copy], plan.outputName, { type: plan.outputMime });

      onProgress?.({ stage: 'Media export ready', progress: 100 });
      return {
        file: outFile,
        commandPreview: `ffmpeg ${plan.args.join(' ')}`,
        summary: plan.summary,
      };
    } finally {
      await ff.deleteFile(safeInput).catch(() => {});
      await ff.deleteFile(outInternalName).catch(() => {});
    }
  } finally {
    ff.off('progress', progressHandler);
  }
}

/* -------------------------------------------------------------------------- */
/* 4. Local Whisper Auto-Subtitles (.SRT / .VTT) via Transformers.js          */
/* -------------------------------------------------------------------------- */

function formatSubtitleTime(sec: number, sep: ',' | '.'): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(ms).padStart(3, '0')}`;
}

async function decodeAudioTo16kMono(file: File): Promise<Float32Array> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error('Web Audio API is unavailable in this browser.');
  const ctx = new AudioCtx({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    if (decoded.sampleRate === 16000 && decoded.numberOfChannels === 1) {
      return decoded.getChannelData(0).slice();
    }
    const targetLen = Math.max(1, Math.ceil(decoded.duration * 16000));
    const offline = new OfflineAudioContext(1, targetLen, 16000);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0).slice();
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function runLocalWhisperSubtitles(
  file: File,
  format: 'srt' | 'vtt' = 'srt',
  onProgress?: HeavyProgressCb,
): Promise<{ subtitleText: string; file: File; chunkCount: number }> {
  onProgress?.({ stage: 'Decoding audio track to 16kHz mono PCM...', progress: 10 });
  const audioSamples = await decodeAudioTo16kMono(file);

  onProgress?.({ stage: 'Loading quantized Whisper-tiny model...', progress: 25 });
  const transformers = await import('@huggingface/transformers');
  transformers.env.allowLocalModels = false;

  const transcriber = await (transformers.pipeline as unknown as (
    task: string,
    model: string,
    opts: Record<string, unknown>,
  ) => Promise<(audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string; chunks?: { timestamp: [number, number | null]; text: string }[] }>>)(
    'automatic-speech-recognition',
    'Xenova/whisper-tiny.en',
    {
      dtype: 'q8',
      progress_callback: (info: { progress?: number; file?: string }) => {
        if (typeof info?.progress === 'number') {
          onProgress?.({
            stage: `Caching ${info.file || 'Whisper weights'} (${Math.round(info.progress)}%)`,
            progress: Math.min(85, 25 + Math.round(info.progress * 0.6)),
          });
        }
      },
    },
  );

  onProgress?.({ stage: 'Transcribing speech with timestamps...', progress: 90 });
  const res = await transcriber(audioSamples, {
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });

  const chunks =
    res.chunks && res.chunks.length > 0
      ? res.chunks
      : [{ timestamp: [0, Math.max(2, audioSamples.length / 16000)] as [number, number], text: res.text }];

  const sep = format === 'srt' ? ',' : '.';
  const body = chunks
    .map((c, idx) => {
      const start = c.timestamp[0] ?? idx * 3;
      const end = c.timestamp[1] ?? start + 3;
      return `${idx + 1}\n${formatSubtitleTime(start, sep)} --> ${formatSubtitleTime(end, sep)}\n${c.text.trim()}`;
    })
    .join('\n\n');

  const subtitleText = format === 'vtt' ? `WEBVTT\n\n${body}` : body;
  const outFile = new File([subtitleText], replaceExt(file.name, format), {
    type: format === 'vtt' ? 'text/vtt' : 'application/x-subrip',
  });
  onProgress?.({ stage: 'Subtitles ready', progress: 100 });
  return { subtitleText, file: outFile, chunkCount: chunks.length };
}

/* -------------------------------------------------------------------------- */
/* 5. DuckDB-WASM 100MB+ CSV/Parquet & Read-Only NL-to-SQL Studio             */
/* -------------------------------------------------------------------------- */

export interface DuckDbColumnInfo {
  name: string;
  type: string;
}

export interface DuckDbQueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  elapsedMs: number;
  sql: string;
}

let duckDbPromise: Promise<{ db: import('@duckdb/duckdb-wasm').AsyncDuckDB; workerUrl: string }> | null = null;

async function getDuckDbInstance(onProgress?: HeavyProgressCb) {
  if (!duckDbPromise) {
    duckDbPromise = (async () => {
      onProgress?.({ stage: 'Loading DuckDB-WASM engine...', progress: 15 });
      const duckdb = await import('@duckdb/duckdb-wasm');
      const bundles = duckdb.getJsDelivrBundles();
      const bundle = await duckdb.selectBundle(bundles);
      const workerUrl = URL.createObjectURL(
        new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }),
      );
      const worker = new Worker(workerUrl);
      const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
      const db = new duckdb.AsyncDuckDB(logger, worker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
      onProgress?.({ stage: 'DuckDB-WASM ready', progress: 45 });
      return { db, workerUrl };
    })();
  }
  return await duckDbPromise;
}

const UNSAFE_SQL_REGEX =
  /\b(DROP|DELETE|TRUNCATE|INSERT|UPDATE|ALTER|CREATE|REPLACE|MERGE|UPSERT|ATTACH|DETACH|COPY|INSTALL|LOAD|PRAGMA|EXPORT|IMPORT|CALL|SET|GRANT|REVOKE|EXECUTE|PREPARE|VACUUM|CHECKPOINT)\b/i;

export function assertReadOnlySelectSql(sql: string): string {
  const withoutComments = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\r\n]*/g, ' ');
  const clean = withoutComments.trim().replace(/;+\s*$/, '');
  if (!clean) throw new Error('Enter a SQL SELECT query.');
  if (clean.length > 16_000) {
    throw new Error('SQL query exceeds the 16 KB client safety limit.');
  }
  if (clean.includes(';')) {
    throw new Error('Only a single read-only SQL statement is allowed per execution.');
  }
  if (UNSAFE_SQL_REGEX.test(clean)) {
    throw new Error('Only read-only SELECT / DESCRIBE / SUMMARIZE / WITH queries are permitted in local SQL Studio.');
  }
  if (!/^(SELECT|WITH|DESCRIBE|SHOW|SUMMARIZE)\b/i.test(clean)) {
    throw new Error('Query must start with SELECT, WITH, DESCRIBE, SHOW, or SUMMARIZE.');
  }
  return clean;
}

export function translateNaturalLanguageToSql(
  prompt: string,
  columns: DuckDbColumnInfo[],
  tableName = 'dataset',
): string {
  const safeTable = sanitizeSqlIdentifier(tableName, 'dataset');
  const q = prompt.trim().toLowerCase();
  const numColRaw = columns.find((c) => /INT|DOUBLE|FLOAT|DECIMAL|NUMERIC|BIGINT/i.test(c.type))?.name;
  const numCol = numColRaw ? sanitizeSqlIdentifier(numColRaw, 'value') : undefined;
  const textColRaw = columns.find((c) => /VARCHAR|TEXT|STRING/i.test(c.type))?.name || columns[0]?.name;
  const textCol = textColRaw ? sanitizeSqlIdentifier(textColRaw, 'category') : undefined;

  if (!q || /\b(preview|first|sample|show all|all rows)\b/.test(q)) {
    return `SELECT * FROM ${safeTable} LIMIT 100;`;
  }
  if (/\b(summary|describe|stats|profile)\b/.test(q)) {
    return `SUMMARIZE ${safeTable};`;
  }
  if (/\b(count|group|breakdown|per|by)\b/.test(q)) {
    const byMatch = q.match(/\bby\s+([a-z0-9_]+)/i);
    const matchedCol = sanitizeSqlIdentifier(
      columns.find((c) => q.includes(c.name.toLowerCase()))?.name ||
        byMatch?.[1] ||
        textCol ||
        'category',
      'category',
    );
    const metric =
      numCol && /\b(sum|total|revenue|amount|price|avg|average)\b/.test(q)
        ? `, ROUND(SUM(TRY_CAST("${numCol}" AS DOUBLE)), 2) AS total_${numCol}, ROUND(AVG(TRY_CAST("${numCol}" AS DOUBLE)), 2) AS avg_${numCol}`
        : '';
    return `SELECT "${matchedCol}", COUNT(*) AS row_count${metric} FROM ${safeTable} GROUP BY "${matchedCol}" ORDER BY row_count DESC LIMIT 25;`;
  }
  if (/\b(top|highest|largest|max|sort)\b/.test(q) && numCol) {
    const matchedNum = sanitizeSqlIdentifier(
      columns.find((c) => q.includes(c.name.toLowerCase()))?.name || numCol,
      numCol,
    );
    const limitMatch = q.match(/\btop\s+(\d+)\b/);
    const limit = limitMatch ? Math.min(500, Math.max(1, Number(limitMatch[1]))) : 20;
    return `SELECT * FROM ${safeTable} ORDER BY TRY_CAST("${matchedNum}" AS DOUBLE) DESC NULLS LAST LIMIT ${limit};`;
  }
  if (/\b(avg|average|sum|min|max|total)\b/.test(q) && numCol) {
    return `SELECT COUNT(*) AS total_rows, ROUND(AVG(TRY_CAST("${numCol}" AS DOUBLE)), 2) AS avg_${numCol}, MIN("${numCol}") AS min_${numCol}, MAX("${numCol}") AS max_${numCol} FROM ${safeTable};`;
  }
  return `SELECT * FROM ${safeTable} LIMIT 100;`;
}

export async function mountFileAndRunDuckDbQuery(
  file: File,
  sqlInput: string,
  onProgress?: HeavyProgressCb,
): Promise<{
  schema: DuckDbColumnInfo[];
  result: DuckDbQueryResult;
}> {
  const { db } = await getDuckDbInstance(onProgress);
  const duckdb = await import('@duckdb/duckdb-wasm');
  const lower = file.name.toLowerCase();
  const vfsName = lower.endsWith('.parquet')
    ? 'local_dataset.parquet'
    : lower.endsWith('.json') || lower.endsWith('.ndjson')
      ? 'local_dataset.json'
      : 'local_dataset.csv';

  onProgress?.({ stage: `Mounting ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)...`, progress: 60 });

  // Zero-copy FileReader registration supports 100MB+ local files cleanly
  try {
    await db.registerFileHandle(vfsName, file, duckdb.DuckDBDataProtocol.BROWSER_FILEREADER, true);
  } catch {
    await db.registerFileBuffer(vfsName, new Uint8Array(await file.arrayBuffer()));
  }

  const conn = await db.connect();
  try {
    const readerFn =
      vfsName.endsWith('.parquet')
        ? `read_parquet('${vfsName}')`
        : vfsName.endsWith('.json')
          ? `read_json_auto('${vfsName}')`
          : `read_csv_auto('${vfsName}', ignore_errors=true)`;

    await conn.query(`CREATE OR REPLACE VIEW dataset AS SELECT * FROM ${readerFn};`);

    const schemaArrow = await conn.query('DESCRIBE dataset;');
    const schemaRows = schemaArrow.toArray().map((r) => r.toJSON()) as {
      column_name?: string;
      column_type?: string;
    }[];
    const schema: DuckDbColumnInfo[] = schemaRows.map((r) => ({
      name: String(r.column_name || 'col'),
      type: String(r.column_type || 'VARCHAR'),
    }));

    const safeSql = assertReadOnlySelectSql(sqlInput);
    onProgress?.({ stage: 'Executing DuckDB query...', progress: 85 });
    const t0 = performance.now();
    const arrowRes = await conn.query(`${safeSql};`);
    const elapsedMs = Math.round(performance.now() - t0);

    const columns = arrowRes.schema.fields.map((f) => f.name);
    const rows = arrowRes
      .toArray()
      .slice(0, 500)
      .map((row) => {
        const obj = row.toJSON() as Record<string, unknown>;
        const clean: Record<string, unknown> = {};
        for (const k of columns) {
          const v = obj[k];
          clean[k] = typeof v === 'bigint' ? v.toString() : v;
        }
        return clean;
      });

    onProgress?.({ stage: 'Query complete', progress: 100 });
    return {
      schema,
      result: {
        columns,
        rows,
        rowCount: arrowRes.numRows,
        elapsedMs,
        sql: safeSql,
      },
    };
  } finally {
    await conn.close();
  }
}

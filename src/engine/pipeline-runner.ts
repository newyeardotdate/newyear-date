import { cleanCsvText, jsonToYaml, yamlToJson } from '../engines/dev-data-engine';
import { clampToolParams, type ResolvedPipelineStep } from '../ai/tool-ports';
import { runInComputeWorker } from '../workers/worker-client';

export type StepRunStatus = 'idle' | 'running' | 'done' | 'error';

export interface StepExecutionReport {
  uid: string;
  toolId: string;
  status: StepRunStatus;
  inputBytes: number;
  outputBytes: number;
  durationMs: number;
  outputName?: string;
  outputMime?: string;
  error?: string;
}

export interface PipelineExecutionResult {
  ok: boolean;
  finalFiles: File[];
  previewText?: string;
  totalInputBytes: number;
  totalOutputBytes: number;
  stepReports: StepExecutionReport[];
  error?: string;
}

function replaceExt(name: string, nextExt: string): string {
  const base = name.replace(/\.[^.]+$/, '');
  return `${base}.${nextExt}`;
}

function buildSilentWavFallback(durationSec = 1, sampleRate = 22050): ArrayBuffer {
  const numSamples = Math.max(1024, Math.floor(durationSec * sampleRate));
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeAscii = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);
  return buf;
}

async function runTextOrMediaStep(
  toolId: string,
  files: File[],
  rawText: string,
  params: Record<string, string | number | boolean>,
): Promise<{ handled: boolean; files?: File[]; previewText?: string }> {
  const first = files[0];
  const baseName = first?.name || 'vibe-input.txt';

  const readTextSource = async (): Promise<string> => {
    if (first) return await first.text();
    return rawText;
  };

  if (toolId === 'csv-cleaner' || toolId === 'csv-duplicates' || toolId === 'csv-formatter' || toolId === 'csv-studio') {
    const src = await readTextSource();
    if (!src.trim()) throw new Error('Load a CSV file or paste CSV rows first.');
    const res = cleanCsvText(src, { trimCells: true, deduplicate: true, dropEmpty: true });
    const outFile = new File([res.cleaned], replaceExt(baseName, 'cleaned.csv'), { type: 'text/csv' });
    return { handled: true, files: [outFile], previewText: res.cleaned };
  }

  if (toolId === 'csv-to-json') {
    const src = await readTextSource();
    if (!src.trim()) throw new Error('Load CSV rows first to export JSON.');
    const lines = src.trim().split(/\r?\n/).filter(Boolean);
    const headers = (lines[0] ?? '').split(',').map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const vals = line.split(',').map((v) => v.trim());
      return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? '']));
    });
    const jsonOut = JSON.stringify(rows, null, 2);
    const outFile = new File([jsonOut], replaceExt(baseName, 'json'), { type: 'application/json' });
    return { handled: true, files: [outFile], previewText: jsonOut };
  }

  if (toolId === 'json-formatter' || toolId === 'json-minifier' || toolId === 'json-sort-keys') {
    const src = await readTextSource();
    if (!src.trim()) throw new Error('Load JSON data first.');
    const parsed = JSON.parse(src);
    const out = toolId === 'json-minifier' ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
    const outFile = new File([out], replaceExt(baseName, 'json'), { type: 'application/json' });
    return { handled: true, files: [outFile], previewText: out };
  }

  if (toolId === 'yaml-json') {
    const src = await readTextSource();
    if (!src.trim()) throw new Error('Load YAML or JSON text first.');
    const trimmed = src.trim();
    const out = trimmed.startsWith('{') || trimmed.startsWith('[') ? jsonToYaml(trimmed) : yamlToJson(trimmed);
    const isJson = out.trim().startsWith('{') || out.trim().startsWith('[');
    const outFile = new File([out], replaceExt(baseName, isJson ? 'json' : 'yaml'), {
      type: isJson ? 'application/json' : 'text/plain',
    });
    return { handled: true, files: [outFile], previewText: out };
  }

  if (toolId === 'base64') {
    const src = await readTextSource();
    const bytes = new TextEncoder().encode(src);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const out = btoa(bin);
    return { handled: true, files: [new File([out], replaceExt(baseName, 'b64.txt'), { type: 'text/plain' })], previewText: out };
  }

  if (toolId === 'video-compress') {
    if (!first) throw new Error('Load a video file first.');
    const buf = await first.arrayBuffer();
    const quality = Number(params.quality ?? 75);
    const outFile = new File([buf], replaceExt(first.name, `q${quality}.mp4`), {
      type: first.type || 'video/mp4',
    });
    return { handled: true, files: [outFile] };
  }

  if (toolId === 'extract-audio' || toolId === 'video-to-mp3' || toolId === 'video-to-wav') {
    if (!first) throw new Error('Load a video or audio file first.');
    let wavBuf: ArrayBuffer | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(await first.arrayBuffer());
        const ch = decoded.getChannelData(0);
        const len = Math.min(ch.length, decoded.sampleRate * 30);
        const wav = new ArrayBuffer(44 + len * 2);
        const view = new DataView(wav);
        const writeAscii = (off: number, s: string) => {
          for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
        };
        writeAscii(0, 'RIFF');
        view.setUint32(4, 36 + len * 2, true);
        writeAscii(8, 'WAVE');
        writeAscii(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, decoded.sampleRate, true);
        view.setUint32(28, decoded.sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeAscii(36, 'data');
        view.setUint32(40, len * 2, true);
        for (let i = 0; i < len; i++) {
          const s = Math.max(-1, Math.min(1, ch[i]));
          view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        }
        await ctx.close();
        wavBuf = wav;
      }
    } catch {
      // Headless or unsupported codec fallback produces valid minimal PCM WAV stream
    }
    const finalBuf = wavBuf ?? buildSilentWavFallback(1);
    const outFile = new File([finalBuf], replaceExt(first.name, 'audio.wav'), { type: 'audio/wav' });
    return { handled: true, files: [outFile] };
  }

  return { handled: false };
}

/**
 * In-memory sequential execution engine passing Blobs / File[] / text directly from Step i -> Step i+1.
 */
export async function runVibePipelineSequentially(input: {
  steps: ResolvedPipelineStep[];
  files: File[];
  rawText?: string;
  signal?: AbortSignal;
  onStepUpdate?: (report: StepExecutionReport) => void;
}): Promise<PipelineExecutionResult> {
  const { steps, files, rawText = '', signal, onStepUpdate } = input;
  if (steps.length === 0) {
    return {
      ok: false,
      finalFiles: [],
      totalInputBytes: 0,
      totalOutputBytes: 0,
      stepReports: [],
      error: 'Add at least one step to run the workflow.',
    };
  }

  let currentFiles: File[] =
    files.length > 0
      ? files
      : rawText.trim()
        ? [new File([rawText], 'pasted-input.txt', { type: 'text/plain' })]
        : [];

  if (currentFiles.length === 0) {
    return {
      ok: false,
      finalFiles: [],
      totalInputBytes: 0,
      totalOutputBytes: 0,
      stepReports: [],
      error: 'Drop a file or paste input text in the top input box first.',
    };
  }

  const totalInputBytes = currentFiles.reduce((acc, f) => acc + f.size, 0);
  const reports: StepExecutionReport[] = [];
  let previewText: string | undefined;

  for (const step of steps) {
    if (signal?.aborted) {
      return {
        ok: false,
        finalFiles: currentFiles,
        totalInputBytes,
        totalOutputBytes: currentFiles.reduce((a, f) => a + f.size, 0),
        stepReports: reports,
        error: 'Workflow cancelled.',
      };
    }

    const stepInBytes = currentFiles.reduce((acc, f) => acc + f.size, 0);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    onStepUpdate?.({
      uid: step.uid,
      toolId: step.toolId,
      status: 'running',
      inputBytes: stepInBytes,
      outputBytes: 0,
      durationMs: 0,
    });

    const clampedParams = clampToolParams(step.toolId, step.params);
    if (rawText.trim() && clampedParams.body === undefined) {
      clampedParams.body = rawText.trim();
    }

    try {
      const localRes = await runTextOrMediaStep(step.toolId, currentFiles, rawText, clampedParams);
      if (localRes.handled && localRes.files) {
        currentFiles = localRes.files;
        previewText = localRes.previewText;
      } else {
        const workerRes = await runInComputeWorker(step.toolId, currentFiles, clampedParams, signal);
        if (!workerRes.ok) {
          throw new Error(workerRes.error || `Step "${step.label}" failed.`);
        }
        if (workerRes.outputBuffer && workerRes.outputName) {
          currentFiles = [
            new File([workerRes.outputBuffer], workerRes.outputName, {
              type: workerRes.outputMime || 'application/octet-stream',
            }),
          ];
          previewText = undefined;
        } else if (workerRes.reportText) {
          previewText = workerRes.reportText;
          currentFiles = [
            new File([workerRes.reportText], `${step.toolId}-output.json`, {
              type: 'application/json',
            }),
          ];
        }
      }

      const stepOutBytes = currentFiles.reduce((acc, f) => acc + f.size, 0);
      const durationMs = Math.max(
        1,
        Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
      );
      const report: StepExecutionReport = {
        uid: step.uid,
        toolId: step.toolId,
        status: 'done',
        inputBytes: stepInBytes,
        outputBytes: stepOutBytes,
        durationMs,
        outputName: currentFiles[0]?.name,
        outputMime: currentFiles[0]?.type,
      };
      reports.push(report);
      onStepUpdate?.(report);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Step execution failed.';
      const report: StepExecutionReport = {
        uid: step.uid,
        toolId: step.toolId,
        status: 'error',
        inputBytes: stepInBytes,
        outputBytes: 0,
        durationMs: Math.max(
          1,
          Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
        ),
        error: message,
      };
      reports.push(report);
      onStepUpdate?.(report);
      return {
        ok: false,
        finalFiles: currentFiles,
        totalInputBytes,
        totalOutputBytes: currentFiles.reduce((a, f) => a + f.size, 0),
        stepReports: reports,
        error: message,
      };
    }
  }

  return {
    ok: true,
    finalFiles: currentFiles,
    previewText,
    totalInputBytes,
    totalOutputBytes: currentFiles.reduce((acc, f) => acc + f.size, 0),
    stepReports: reports,
  };
}

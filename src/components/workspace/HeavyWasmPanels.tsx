import React, { useMemo, useState } from 'react';
import {
  CheckSealIcon,
  CopyDuplicateIcon,
  RunPlayIcon,
  UploadTrayIcon,
} from '@/components/icons/AtelierIcons';
import {
  mountFileAndRunDuckDbQuery,
  parseNaturalLanguageToFfmpegPlan,
  runFfmpegWasmTask,
  runLocalTesseractOcr,
  runLocalWhisperSubtitles,
  runWebGpuBgRemoval,
  translateNaturalLanguageToSql,
  type DuckDbColumnInfo,
  type DuckDbQueryResult,
  type HeavyProgress,
} from '@/engines/heavy-wasm-engine';
import { createSampleFileForKind } from '@/engines/sample-generator';
import type { ToolManifest } from '@/registry/tools.manifest';

interface HeavyPanelProps {
  tool: ToolManifest;
  loadedFiles: File[];
  onLoadSampleFile: (file: File) => void;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

const ProgressBar: React.FC<{ progress: HeavyProgress | null }> = ({ progress }) => {
  if (!progress) return null;
  const pct = Math.max(4, Math.min(100, progress.progress ?? 15));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
        <span>{progress.stage}</span>
        {typeof progress.progress === 'number' && <span className="mono">{progress.progress}%</span>}
      </div>
      <div style={{ height: 6, borderRadius: 99, background: 'var(--border-subtle)', overflow: 'hidden' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: 'var(--accent)',
            transition: 'width 180ms ease',
          }}
        />
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. Tesseract.js Offline OCR Panel                                          */
/* -------------------------------------------------------------------------- */
export const OcrHeavyPanel: React.FC<HeavyPanelProps> = ({
  tool,
  loadedFiles,
  onLoadSampleFile,
  onSuccess,
}) => {
  const [lang, setLang] = useState<'eng' | 'spa' | 'deu' | 'hin' | 'fra'>('eng');
  const [searchablePdf, setSearchablePdf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<HeavyProgress | null>(null);
  const [textOut, setTextOut] = useState('');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const file = loadedFiles[0];

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    try {
      const res = await runLocalTesseractOcr(
        file,
        { language: lang, generateSearchablePdf: searchablePdf },
        setProgress,
      );
      setTextOut(res.text || '(No text detected)');
      let outBytes = new TextEncoder().encode(res.text).byteLength;
      if (res.searchablePdfBytes) {
        const copy = new Uint8Array(res.searchablePdfBytes.byteLength);
        copy.set(res.searchablePdfBytes);
        const blob = new Blob([copy], { type: 'application/pdf' });
        outBytes = blob.size;
        setPdfUrl(URL.createObjectURL(blob));
      }
      onSuccess({
        msg: `OCR extracted ${res.text.length} chars (${res.confidence}% confidence)`,
        inputBytes: file.size,
        outputBytes: outBytes,
        fileHash: `${tool.id}-${file.name}-${lang}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <label style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
          Language
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as typeof lang)}
            style={{ padding: '5px 8px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
          >
            <option value="eng">English (eng)</option>
            <option value="spa">Spanish (spa)</option>
            <option value="deu">German (deu)</option>
            <option value="hin">Hindi (hin)</option>
            <option value="fra">French (fra)</option>
          </select>
        </label>
        <label style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <input type="checkbox" checked={searchablePdf} onChange={(e) => setSearchablePdf(e.target.checked)} />
          Export Searchable PDF
        </label>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {file && (
          <span className="format-chip" style={{ fontSize: '0.73rem', color: 'var(--hint)' }}>
            Loaded: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
          </span>
        )}
        {!file ? (
          <>
            <button type="button" className="pill-btn-primary" onClick={() => document.getElementById('forge-file-input')?.click()}>
              <UploadTrayIcon size={14} /> Choose Image or PDF
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => void createSampleFileForKind('image').then(onLoadSampleFile)}
            >
              Try Sample Image
            </button>
          </>
        ) : (
          <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void handleRun()}>
            <RunPlayIcon size={14} /> {busy ? 'Running OCR...' : `Run Tesseract OCR (${file.name})`}
          </button>
        )}
        {pdfUrl && (
          <a href={pdfUrl} download="searchable-ocr.pdf" className="pill-btn-primary" style={{ textDecoration: 'none' }}>
            Download Searchable PDF
          </a>
        )}
        {textOut && (
          <button
            type="button"
            className="pill-btn"
            onClick={() => {
              void navigator.clipboard?.writeText(textOut);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <CheckSealIcon size={14} /> : <CopyDuplicateIcon size={14} />}
            {copied ? 'Copied' : 'Copy Text'}
          </button>
        )}
      </div>

      {busy && <ProgressBar progress={progress} />}
      {error && <div style={{ fontSize: '0.79rem', color: 'var(--danger)' }}>{error}</div>}
      {textOut && (
        <textarea
          rows={6}
          readOnly
          value={textOut}
          aria-label="OCR output text"
          style={{
            width: '100%',
            borderRadius: 9,
            padding: 10,
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '0.76rem',
          }}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. WebGPU / ONNX AI Background Removal Panel                               */
/* -------------------------------------------------------------------------- */
export const BgRemoverHeavyPanel: React.FC<HeavyPanelProps> = ({
  tool,
  loadedFiles,
  onLoadSampleFile,
  onSuccess,
}) => {
  const [useNeural, setUseNeural] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<HeavyProgress | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);
  const [afterUrl, setAfterUrl] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState('');
  const [splitPos, setSplitPos] = useState(50);
  const [error, setError] = useState('');

  const file = loadedFiles[0];

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    const nextBefore = URL.createObjectURL(file);
    setBeforeUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextBefore;
    });
    try {
      const res = await runWebGpuBgRemoval(file, { useNeuralModel: useNeural }, setProgress);
      const nextAfter = URL.createObjectURL(res.blob);
      setAfterUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextAfter;
      });
      setEngineUsed(res.engineUsed);
      onSuccess({
        msg: `Cutout ready via ${res.engineUsed}`,
        inputBytes: file.size,
        outputBytes: res.blob.size,
        fileHash: `${tool.id}-${file.name}-${res.engineUsed}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Background removal failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={useNeural} onChange={(e) => setUseNeural(e.target.checked)} />
        Use Neural AI RMBG-1.4 (WebGPU / ONNX with instant offline fallback)
      </label>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {file && (
          <span className="format-chip" style={{ fontSize: '0.73rem', color: 'var(--hint)' }}>
            Loaded: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
          </span>
        )}
        {!file ? (
          <>
            <button type="button" className="pill-btn-primary" onClick={() => document.getElementById('forge-file-input')?.click()}>
              <UploadTrayIcon size={14} /> Choose Image
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => void createSampleFileForKind('image').then(onLoadSampleFile)}
            >
              Try Sample Photo
            </button>
          </>
        ) : (
          <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void handleRun()}>
            <RunPlayIcon size={14} /> {busy ? 'Segmenting...' : `Remove Background (${file.name})`}
          </button>
        )}
        {afterUrl && (
          <a href={afterUrl} download="cutout-transparent.png" className="pill-btn-primary" style={{ textDecoration: 'none' }}>
            Download Transparent PNG
          </a>
        )}
      </div>

      {busy && <ProgressBar progress={progress} />}
      {engineUsed && (
        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
          Engine: {engineUsed}
        </div>
      )}
      {error && <div style={{ fontSize: '0.79rem', color: 'var(--danger)' }}>{error}</div>}

      {beforeUrl && afterUrl && (
        <div style={{ borderRadius: 10, padding: 10, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ position: 'relative', width: '100%', maxHeight: 220, overflow: 'hidden', borderRadius: 8 }}>
            <img src={afterUrl} alt="Transparent cutout" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block' }} />
            <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}>
              <img src={beforeUrl} alt="Original" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block' }} />
            </div>
          </div>
          <input type="range" min={0} max={100} value={splitPos} onChange={(e) => setSplitPos(Number(e.target.value))} aria-label="Before and after cutout slider" />
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. FFmpeg.wasm + Whisper Subtitles Panel                                   */
/* -------------------------------------------------------------------------- */
export const MediaHeavyPanel: React.FC<HeavyPanelProps> = ({ tool, loadedFiles, onSuccess }) => {
  const isWhisper = tool.id.includes('whisper');
  const [instruction, setInstruction] = useState(
    tool.id === 'video-to-gif'
      ? 'convert to gif 12fps'
      : tool.id === 'extract-audio' || tool.id === 'video-to-mp3'
        ? 'extract audio mp3'
        : 'cut 0:00 to 0:15, compress',
  );
  const [subFormat, setSubFormat] = useState<'srt' | 'vtt'>('srt');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<HeavyProgress | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState('');
  const [textPreview, setTextPreview] = useState('');
  const [error, setError] = useState('');

  const file = loadedFiles[0];
  const planned = useMemo(
    () => (isWhisper ? null : parseNaturalLanguageToFfmpegPlan(instruction, file?.name || 'clip.mp4')),
    [instruction, file?.name, isWhisper],
  );

  const handleRun = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setDownloadUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    try {
      if (isWhisper) {
        const res = await runLocalWhisperSubtitles(file, subFormat, setProgress);
        setTextPreview(res.subtitleText);
        setDownloadName(res.file.name);
        setDownloadUrl(URL.createObjectURL(res.file));
        onSuccess({
          msg: `Transcribed ${res.chunkCount} subtitle cues locally`,
          inputBytes: file.size,
          outputBytes: res.file.size,
          fileHash: `${tool.id}-${file.name}-${subFormat}`,
        });
      } else {
        const res = await runFfmpegWasmTask(file, instruction, setProgress);
        setTextPreview(`${res.summary}\nCommand: ${res.commandPreview}`);
        setDownloadName(res.file.name);
        setDownloadUrl(URL.createObjectURL(res.file));
        onSuccess({
          msg: `FFmpeg exported ${res.file.name}`,
          inputBytes: file.size,
          outputBytes: res.file.size,
          fileHash: `${tool.id}-${file.name}-${res.commandPreview}`,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media processing failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {isWhisper ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Subtitle Format:</span>
          {(['srt', 'vtt'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              className={subFormat === fmt ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 30, fontSize: '0.75rem' }}
              onClick={() => setSubFormat(fmt)}
            >
              .{fmt.toUpperCase()}
            </button>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="e.g. cut 0:05 to 0:22, crop 9:16 vertical, compress"
            aria-label="Natural language FFmpeg instruction"
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 8,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-strong)',
              fontSize: '0.82rem',
            }}
          />
          {planned && (
            <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
              Plan: {planned.summary} · ffmpeg {planned.args.join(' ')}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {file && (
          <span className="format-chip" style={{ fontSize: '0.73rem', color: 'var(--hint)' }}>
            Loaded: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
          </span>
        )}
        {!file ? (
          <button type="button" className="pill-btn-primary" onClick={() => document.getElementById('forge-file-input')?.click()}>
            <UploadTrayIcon size={14} /> Choose Video or Audio File
          </button>
        ) : (
          <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void handleRun()}>
            <RunPlayIcon size={14} /> {busy ? 'Processing Locally...' : isWhisper ? 'Transcribe Subtitles (Whisper)' : 'Execute FFmpeg.wasm'}
          </button>
        )}
        {downloadUrl && (
          <a href={downloadUrl} download={downloadName} className="pill-btn-primary" style={{ textDecoration: 'none' }}>
            Download {downloadName}
          </a>
        )}
      </div>

      {busy && <ProgressBar progress={progress} />}
      {error && <div style={{ fontSize: '0.79rem', color: 'var(--danger)' }}>{error}</div>}
      {textPreview && (
        <pre
          className="mono"
          style={{
            margin: 0,
            padding: 10,
            borderRadius: 9,
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.74rem',
            maxHeight: 180,
            overflow: 'auto',
          }}
        >
          {textPreview}
        </pre>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. DuckDB-WASM 100MB+ CSV/Parquet & NL-to-SQL Studio                       */
/* -------------------------------------------------------------------------- */
export const DuckDbStudioPanel: React.FC<HeavyPanelProps> = ({
  tool,
  loadedFiles,
  onLoadSampleFile,
  onSuccess,
}) => {
  const [nlPrompt, setNlPrompt] = useState('count rows by category');
  const [sql, setSql] = useState('SELECT * FROM dataset LIMIT 100;');
  const [schema, setSchema] = useState<DuckDbColumnInfo[]>([]);
  const [queryResult, setQueryResult] = useState<DuckDbQueryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<HeavyProgress | null>(null);
  const [error, setError] = useState('');

  const file = loadedFiles[0];

  const handleRun = async (overrideSql?: string) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const targetSql = overrideSql ?? sql;
      const out = await mountFileAndRunDuckDbQuery(file, targetSql, setProgress);
      setSchema(out.schema);
      setQueryResult(out.result);
      onSuccess({
        msg: `DuckDB returned ${out.result.rowCount} rows in ${out.result.elapsedMs}ms`,
        inputBytes: file.size,
        outputBytes: JSON.stringify(out.result.rows).length,
        fileHash: `${tool.id}-${file.name}-${targetSql.slice(0, 32)}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'DuckDB query failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleNlTranslate = () => {
    const generated = translateNaturalLanguageToSql(nlPrompt, schema, 'dataset');
    setSql(generated);
    if (file) void handleRun(generated);
  };

  const chartData = useMemo(() => {
    if (!queryResult || queryResult.columns.length < 2 || queryResult.rows.length === 0) return null;
    const labelCol = queryResult.columns[0];
    const numCol = queryResult.columns.find((c, idx) => idx > 0 && typeof queryResult.rows[0]?.[c] === 'number');
    if (!numCol) return null;
    const bars = queryResult.rows.slice(0, 8).map((r) => ({
      label: String(r[labelCol] ?? ''),
      value: Number(r[numCol] ?? 0),
    }));
    const maxVal = Math.max(1, ...bars.map((b) => Math.abs(b.value)));
    return { labelCol, numCol, bars, maxVal };
  }, [queryResult]);

  const exportCsvUrl = useMemo(() => {
    if (!queryResult || queryResult.rows.length === 0) return null;
    const header = queryResult.columns.join(',');
    const lines = queryResult.rows.map((r) =>
      queryResult.columns.map((c) => JSON.stringify(r[c] ?? '')).join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv' });
    return URL.createObjectURL(blob);
  }, [queryResult]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          type="text"
          value={nlPrompt}
          onChange={(e) => setNlPrompt(e.target.value)}
          placeholder="Ask in plain English (e.g. count rows by category, top 10 by price)..."
          aria-label="Natural language SQL question"
          style={{
            flex: 1,
            minWidth: 220,
            padding: '7px 10px',
            borderRadius: 8,
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-strong)',
            fontSize: '0.8rem',
          }}
        />
        <button type="button" className="pill-btn" style={{ height: 34, fontSize: '0.77rem' }} onClick={handleNlTranslate}>
          NL → SQL
        </button>
      </div>

      <textarea
        rows={3}
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        aria-label="Read-only DuckDB SQL query"
        style={{
          width: '100%',
          borderRadius: 9,
          padding: 9,
          background: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-subtle)',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '0.77rem',
        }}
      />

      {schema.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {schema.map((col) => (
            <span key={col.name} className="format-chip" style={{ fontSize: '0.7rem' }}>
              {col.name}: {col.type}
            </span>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {file && (
          <span className="format-chip" style={{ fontSize: '0.73rem', color: 'var(--hint)' }}>
            Loaded: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
          </span>
        )}
        {!file ? (
          <>
            <button type="button" className="pill-btn-primary" onClick={() => document.getElementById('forge-file-input')?.click()}>
              <UploadTrayIcon size={14} /> Open CSV / Parquet (100MB+ OK)
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => void createSampleFileForKind('csv').then(onLoadSampleFile)}
            >
              Try Sample CSV
            </button>
          </>
        ) : (
          <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void handleRun()}>
            <RunPlayIcon size={14} /> {busy ? 'Querying DuckDB...' : `Run DuckDB Query (${file.name})`}
          </button>
        )}
        {exportCsvUrl && (
          <a href={exportCsvUrl} download="duckdb-result.csv" className="pill-btn" style={{ textDecoration: 'none' }}>
            Export Result CSV
          </a>
        )}
      </div>

      {busy && <ProgressBar progress={progress} />}
      {error && <div style={{ fontSize: '0.79rem', color: 'var(--danger)' }}>{error}</div>}

      {chartData && (
        <div style={{ padding: 10, borderRadius: 9, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
            Chart: {chartData.numCol} by {chartData.labelCol}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {chartData.bars.map((b) => (
              <div key={b.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(72px, 110px) 1fr minmax(42px, 56px)', alignItems: 'center', gap: 8, fontSize: '0.72rem' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.label}</span>
                <div style={{ height: 10, borderRadius: 99, background: 'var(--border-subtle)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(4, (Math.abs(b.value) / chartData.maxVal) * 100)}%`, height: '100%', background: 'var(--accent)' }} />
                </div>
                <span className="mono" style={{ textAlign: 'right' }}>{b.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {queryResult && (
        <>
          <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            {queryResult.rowCount} rows · {queryResult.elapsedMs} ms · Read-Only DuckDB-WASM
          </div>
          <div className="csv-table-wrap">
            <table className="csv-table">
              <thead>
                <tr>
                  {queryResult.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queryResult.rows.slice(0, 50).map((row, rIdx) => (
                  <tr key={rIdx}>
                    {queryResult.columns.map((c) => (
                      <td key={c}>{String(row[c] ?? '')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

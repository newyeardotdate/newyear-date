import React, { useEffect, useMemo, useState } from 'react';
import { zipSync, unzipSync } from 'fflate';
import { cleanCsvText, jsonToYaml, parseCsvRows, yamlToJson } from '@/engines/dev-data-engine';
import { createDocumentPdf } from '@/engines/pdf-engine';
import { extractXlsxAsCsv } from '@/engines/ooxml-engine';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';
import { UploadTrayIcon } from '@/components/icons/AtelierIcons';

type DataTab = 'table' | 'chart' | 'convert' | 'archive';

interface DataSpreadsheetStudioProps {
  tool: ToolManifest;
  loadedFiles: File[];
  initialText?: string;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

function defaultDataTab(slug: string): DataTab {
  if (slug.includes('chart')) return 'chart';
  if (slug.includes('zip') || slug.includes('archive') || slug.includes('folder') || slug.includes('duplicate') || slug.includes('batch-rename') || slug.includes('hex') || slug.includes('file-')) {
    return 'archive';
  }
  if (slug.includes('json') || slug.includes('yaml') || slug.includes('toml') || slug.includes('xml') || slug.includes('sql') || slug.includes('har')) {
    return 'convert';
  }
  return 'table';
}

export const DataSpreadsheetStudio: React.FC<DataSpreadsheetStudioProps> = ({
  tool,
  loadedFiles,
  initialText,
  onSuccess,
}) => {
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);
  const [tab, setTab] = useState<DataTab>(() => defaultDataTab(tool.slug));
  const [rawInput, setRawInput] = useState(
    () =>
      initialText ||
      'product,category,sales,price\nPDF Studio,Documents,420,0\nPhotoQuill Canvas,Images,380,0\nMedia Timeline,Audio,295,0\nData Grid,Analytics,340,0',
  );
  const [filterText, setFilterText] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [chartColIdx, setChartColIdx] = useState<number | null>(null);
  const [zipEntries, setZipEntries] = useState<{ name: string; bytes: number; data: Uint8Array }[]>([]);
  const [fileReport, setFileReport] = useState('');
  const [convertOut, setConvertOut] = useState('');
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportName, setExportName] = useState('');
  const [exportBytes, setExportBytes] = useState(0);

  useEffect(() => {
    setTab(defaultDataTab(tool.slug));
  }, [tool.slug]);

  useEffect(() => {
    if (initialText) setRawInput(initialText);
  }, [initialText]);

  useEffect(() => {
    const first = loadedFiles[0];
    if (!first) return;
    if (first.name.toLowerCase().endsWith('.zip') || first.type.includes('zip')) {
      void first.arrayBuffer().then((buf) => {
        let total = 0;
        const entries = unzipSync(new Uint8Array(buf), {
          filter: (f) => {
            total += f.originalSize;
            return f.originalSize <= 25 * 1024 * 1024 && total <= 50 * 1024 * 1024;
          },
        });
        setZipEntries(Object.entries(entries).map(([name, data]) => ({ name, bytes: data.byteLength, data })));
        setFileReport('');
        setTab('archive');
      }).catch((err) => {
        setFileReport(err instanceof Error ? err.message : 'Unable to unpack ZIP archive.');
      });
      return;
    }
    if (first.name.toLowerCase().endsWith('.xlsx')) {
      void first.arrayBuffer().then((buf) => {
        const csv = extractXlsxAsCsv(buf);
        if (csv) {
          setRawInput(csv);
          setFileReport('');
          setTab('table');
        }
      }).catch((err) => {
        setFileReport(err instanceof Error ? err.message : 'Unable to parse .xlsx workbook.');
      });
      return;
    }
    if (first.type.startsWith('text/') || /\.(csv|tsv|json|ya?ml|xml|toml|har|sql)$/i.test(first.name)) {
      const cap = 2 * 1024 * 1024;
      void first.slice(0, cap).text().then((txt) => {
        setRawInput(txt);
        setFileReport(first.size > cap ? `Notice: loaded first 2 MB of ${(first.size / (1024 * 1024)).toFixed(1)} MB file.` : '');
      }).catch((err) => {
        setFileReport(err instanceof Error ? err.message : 'Unable to read text file.');
      });
    } else {
      void first.arrayBuffer().then(async (buf) => {
        const digest = await crypto.subtle.digest('SHA-256', buf);
        const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
        setFileReport(`File: ${first.name}\nType: ${first.type || 'Binary'}\nSize: ${(first.size / 1024).toFixed(2)} KB (${first.size.toLocaleString()} B)\nSHA-256: ${hex}`);
        setTab('archive');
      }).catch((err) => {
        setFileReport(err instanceof Error ? err.message : 'Unable to inspect binary file.');
      });
    }
  }, [loadedFiles]);

  const tableData = useMemo(() => {
    const rows = parseCsvRows(rawInput);
    const headers = rows[0] ?? [];
    const filtered = rows.slice(1).filter((r) => !filterText.trim() || r.some((c) => c.toLowerCase().includes(filterText.toLowerCase())));
    const body =
      sortCol === null
        ? filtered
        : [...filtered].sort((a, b) => {
            const av = a[sortCol] ?? '';
            const bv = b[sortCol] ?? '';
            const an = Number(av);
            const bn = Number(bv);
            const cmp = !Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '' ? an - bn : av.localeCompare(bv);
            return sortAsc ? cmp : -cmp;
          });
    const seen = new Set<string>();
    let dupes = 0;
    let emptyCells = 0;
    for (const r of rows.slice(1)) {
      const key = r.join('\0');
      if (seen.has(key)) dupes++;
      else seen.add(key);
      for (let i = 0; i < headers.length; i++) {
        if (!r[i]) emptyCells++;
      }
    }
    return { headers, body, totalRows: rows.length - 1, dupes, emptyCells };
  }, [rawInput, filterText, sortCol, sortAsc]);

  const numericStats = useMemo(() => {
    const nums: number[] = [];
    for (const r of tableData.body) {
      for (const c of r) {
        if (/^-?\d+(?:\.\d+)?$/.test(c)) nums.push(Number(c));
      }
    }
    if (nums.length === 0) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    const sum = nums.reduce((a, b) => a + b, 0);
    const mean = sum / nums.length;
    const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    return {
      count: nums.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      mean: mean.toFixed(2),
      median: median.toFixed(2),
      stdDev: Math.sqrt(variance).toFixed(2),
    };
  }, [tableData]);

  const numericCols = useMemo(
    () =>
      tableData.headers
        .map((h, idx) => ({
          idx,
          name: h || `Col ${idx + 1}`,
          isNum: tableData.body.some((r) => /^-?\d+(\.\d+)?$/.test(r[idx] || '')),
        }))
        .filter((c) => c.isNum),
    [tableData],
  );

  const chartBars = useMemo(() => {
    const rows = tableData.body.slice(0, 12);
    const pickedIdx = chartColIdx !== null && numericCols.some((c) => c.idx === chartColIdx)
      ? chartColIdx
      : numericCols[0]?.idx ?? -1;
    if (pickedIdx === -1) return [];
    const values = rows.map((r) => Number(r[pickedIdx]) || 0);
    const maxVal = Math.max(1, ...values.map(Math.abs));
    return rows.map((r, i) => ({
      label: (r[0] || `Row ${i + 1}`).slice(0, 14),
      val: values[i],
      pct: Math.round((Math.abs(values[i]) / maxVal) * 100),
    }));
  }, [tableData, numericCols, chartColIdx]);

  const runConvert = (target: 'json' | 'yaml' | 'sql' | 'csv' | 'mock' | 'md' | 'ts') => {
    if (target === 'mock') {
      const sample = Array.from({ length: 8 }, (_, i) => `${i + 1},User ${i + 1},user${i + 1}@example.com,${Math.round(100 + Math.random() * 900)}`).join('\n');
      setRawInput(`id,name,email,score\n${sample}`);
      setConvertOut(`Generated 8 synthetic local CSV rows.`);
      return;
    }
    if (target === 'csv') {
      const res = cleanCsvText(rawInput, { trimCells: true, deduplicate: true, dropEmpty: true });
      setRawInput(res.cleaned);
      setConvertOut(`Cleaned CSV: ${res.rowCount} rows kept, ${res.removedRows} duplicate/empty rows removed.`);
      return;
    }
    if (target === 'json') {
      try {
        const trimmed = rawInput.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          setConvertOut(JSON.stringify(JSON.parse(trimmed), null, 2));
        } else {
          const objs = tableData.body.map((r) => Object.fromEntries(tableData.headers.map((h, i) => [h, r[i] ?? ''])));
          setConvertOut(JSON.stringify(objs, null, 2));
        }
      } catch {
        setConvertOut(yamlToJson(rawInput));
      }
      return;
    }
    if (target === 'yaml') {
      const objs = tableData.body.map((r) => Object.fromEntries(tableData.headers.map((h, i) => [h, r[i] ?? ''])));
      setConvertOut(jsonToYaml(JSON.stringify(objs)));
      return;
    }
    if (target === 'md') {
      const hdr = `| ${tableData.headers.join(' | ')} |`;
      const sep = `| ${tableData.headers.map(() => '---').join(' | ')} |`;
      const rows = tableData.body.map((r) => `| ${tableData.headers.map((_, i) => r[i] ?? '').join(' | ')} |`);
      setConvertOut([hdr, sep, ...rows].join('\n'));
      return;
    }
    if (target === 'ts') {
      const fields = tableData.headers.map((h, i) => {
        const key = (h || `col${i + 1}`).replace(/[^a-zA-Z0-9_]/g, '_');
        const allNum = tableData.body.length > 0 && tableData.body.every((r) => !r[i] || /^-?\d+(\.\d+)?$/.test(r[i]));
        return `  ${key}: ${allNum ? 'number' : 'string'};`;
      });
      setConvertOut(`export interface DataRow {\n${fields.join('\n')}\n}`);
      return;
    }
    const sqlCols = tableData.headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(', ');
    const sqlLines = tableData.body.map(
      (r) => `INSERT INTO data_rows (${sqlCols}) VALUES (${r.map((c) => `'${c.replace(/'/g, "''")}'`).join(', ')});`,
    );
    setConvertOut(sqlLines.join('\n'));
  };

  const exportFile = async (kind: 'csv' | 'json' | 'pdf' | 'zip') => {
    try {
      let blob: Blob;
      const name = `${tool.slug}.${kind}`;
      let mime = 'text/plain';

      if (kind === 'zip') {
        const entries: Record<string, Uint8Array> = {};
        if (loadedFiles.length > 0) {
          for (let i = 0; i < loadedFiles.length; i++) {
            const f = loadedFiles[i];
            const fname = tool.slug.includes('rename') ? `file-${i + 1}-${f.name}` : f.name;
            entries[fname] = new Uint8Array(await f.arrayBuffer());
          }
        } else {
          entries['dataset.csv'] = new TextEncoder().encode(rawInput);
        }
        const zipped = zipSync(entries);
        mime = 'application/zip';
        blob = new Blob([zipped as Uint8Array<ArrayBuffer>], { type: mime });
      } else if (kind === 'pdf') {
        const safeText = rawInput.replace(/[^\x20-\x7E\n\r\t]/g, '?');
        const pdfBytes = await createDocumentPdf(tool.name, safeText);
        mime = 'application/pdf';
        blob = new Blob([pdfBytes as Uint8Array<ArrayBuffer>], { type: mime });
      } else if (kind === 'json') {
        mime = 'application/json';
        const content = convertOut || JSON.stringify(tableData.body.map((r) => Object.fromEntries(tableData.headers.map((h, i) => [h, r[i] ?? '']))), null, 2);
        blob = new Blob([content], { type: mime });
      } else {
        mime = 'text/csv';
        blob = new Blob([rawInput], { type: mime });
      }

      const url = recordSessionResult({ name, mime, blob, toolId: tool.id });
      setExportUrl(url);
      setExportName(name);
      setExportBytes(blob.size);
      onSuccess({
        msg: `Exported ${name} (${Math.max(1, Math.round(blob.size / 1024))} KB) cleanly.`,
        inputBytes: rawInput.length,
        outputBytes: blob.size,
        fileHash: `${tool.id}-${blob.size}`,
      });
    } catch (err) {
      setFileReport(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  return (
    <div className="visual-studio-root">
      <div className="visual-mode-bar" role="tablist" aria-label="Data and archive studio modes">
        {(
          [
            ['table', 'Spreadsheet Grid'],
            ['chart', 'Charts & Stats'],
            ['convert', 'JSON / YAML / SQL'],
            ['archive', 'ZIP & File Inspector'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'pill-btn-primary' : 'pill-btn'}
            style={{ height: 32, fontSize: '0.75rem', padding: '0 11px', flexShrink: 0 }}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}

        <button
          type="button"
          className="pill-btn"
          style={{ height: 32, fontSize: '0.74rem', padding: '0 10px', marginLeft: 'auto', flexShrink: 0 }}
          onClick={() => document.getElementById('forge-file-input')?.click()}
        >
          <UploadTrayIcon size={13} /> Open File
        </button>
      </div>

      {tab === 'table' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter rows..."
              style={{ flex: 1, minWidth: 140, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}
            />
            <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('csv')}>
              Clean &amp; Dedupe
            </button>
            <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('mock')}>
              Generate Mock Rows
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: '0.72rem', color: 'var(--text-secondary)', padding: '5px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <span><strong>Health Profile:</strong> {Math.max(0, tableData.totalRows)} rows × {tableData.headers.length} cols</span>
            <span>Missing cells: <strong style={{ color: tableData.emptyCells > 0 ? 'var(--accent)' : 'var(--success)' }}>{tableData.emptyCells}</strong></span>
            <span>Duplicates: <strong style={{ color: tableData.dupes > 0 ? 'var(--accent)' : 'var(--success)' }}>{tableData.dupes}</strong></span>
            <span style={{ marginLeft: 'auto' }}>Click any header to sort</span>
          </div>
          <div className="csv-table-wrap">
            <table className="csv-table">
              <thead>
                <tr>
                  {tableData.headers.map((h, i) => (
                    <th
                      key={i}
                      style={{ cursor: 'pointer', userSelect: 'none' }}
                      onClick={() => {
                        if (sortCol === i) setSortAsc((v) => !v);
                        else {
                          setSortCol(i);
                          setSortAsc(true);
                        }
                      }}
                      title="Click to sort column"
                    >
                      {h} {sortCol === i ? (sortAsc ? '↑' : '↓') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableData.body.slice(0, 30).map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => <td key={cIdx}>{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'chart' && (
        <div className="visual-subtool-panel">
          {numericCols.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 700 }}>Plot Metric:</span>
              {numericCols.map((c) => {
                const activeIdx = chartColIdx !== null && numericCols.some((x) => x.idx === chartColIdx) ? chartColIdx : numericCols[0].idx;
                return (
                  <button
                    key={c.idx}
                    type="button"
                    className={activeIdx === c.idx ? 'pill-btn-primary' : 'pill-btn'}
                    style={{ height: 25, fontSize: '0.71rem', padding: '0 8px' }}
                    onClick={() => setChartColIdx(c.idx)}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
          {numericStats && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: '0.76rem' }}>
              <span>Count: <strong>{numericStats.count}</strong></span>
              <span>Min: <strong>{numericStats.min}</strong></span>
              <span>Max: <strong>{numericStats.max}</strong></span>
              <span>Mean: <strong>{numericStats.mean}</strong></span>
              <span>Median: <strong>{numericStats.median}</strong></span>
              <span>StdDev: <strong>{numericStats.stdDev}</strong></span>
            </div>
          )}
          {chartBars.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {chartBars.map((b, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr) 52px', gap: 8, alignItems: 'center', fontSize: '0.74rem' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.label}</span>
                  <div style={{ height: 14, borderRadius: 999, background: 'var(--bg-surface)', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ width: `${Math.max(4, b.pct)}%`, height: '100%', background: 'var(--accent)' }} />
                  </div>
                  <span className="mono" style={{ textAlign: 'right' }}>{b.val}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Add a numeric column in CSV data to chart values visually.</div>
          )}
        </div>
      )}

      {tab === 'convert' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="pill-btn-primary" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('json')}>To JSON</button>
            <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('yaml')}>To YAML</button>
            <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('sql')}>To SQL Inserts</button>
            <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('md')}>Markdown Table</button>
            <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => runConvert('ts')}>TypeScript Type</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
            <textarea rows={6} value={rawInput} onChange={(e) => setRawInput(e.target.value)} className="mono" style={{ padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.75rem' }} />
            <textarea rows={6} readOnly value={convertOut} placeholder="Converted result appears here..." className="mono" style={{ padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.75rem' }} />
          </div>
        </div>
      )}

      {tab === 'archive' && (
        <div className="visual-subtool-panel">
          {fileReport && <pre className="mono" style={{ margin: 0, padding: 10, borderRadius: 8, background: 'var(--bg-surface)', fontSize: '0.75rem', whiteSpace: 'pre-wrap' }}>{fileReport}</pre>}
          {zipEntries.length > 0 && (
            <div style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong>Archive Contents ({zipEntries.length} files):</strong>
              {zipEntries.slice(0, 25).map((e) => (
                <div key={e.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '4px 6px', borderBottom: '1px solid var(--border-subtle)' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span className="mono">{(e.bytes / 1024).toFixed(1)} KB</span>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ height: 22, fontSize: '0.68rem', padding: '0 7px' }}
                      onClick={() => {
                        const blob = new Blob([e.data as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
                        const dlUrl = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = dlUrl;
                        a.download = e.name.split('/').pop() || e.name;
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
                      }}
                    >
                      Extract
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            {loadedFiles.length > 0 ? `${loadedFiles.length} local file(s) staged and ready to package into ZIP.` : 'Drop any ZIP archive to inspect entries, or multiple files to bundle a ZIP cleanly.'}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="pill-btn-primary" onClick={() => void exportFile('csv')}>Export CSV</button>
          <button type="button" className="pill-btn" onClick={() => void exportFile('json')}>Export JSON</button>
          <button type="button" className="pill-btn" onClick={() => void exportFile('pdf')}>Export PDF</button>
          <button type="button" className="pill-btn" onClick={() => void exportFile('zip')}>Package ZIP</button>
        </div>
        {exportUrl && (
          <a href={exportUrl} download={exportName} className="pill-btn" style={{ borderColor: 'var(--success-border)', color: 'var(--success)', textDecoration: 'none' }}>
            Download {exportName} ({Math.max(1, Math.round(exportBytes / 1024))} KB)
          </a>
        )}
      </div>
    </div>
  );
};

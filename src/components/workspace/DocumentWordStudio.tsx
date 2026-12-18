import React, { useEffect, useMemo, useState } from 'react';
import { createDocumentPdf } from '@/engines/pdf-engine';
import { buildDocxBytes, extractDocxText } from '@/engines/ooxml-engine';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';

type WordTab = 'write' | 'transform' | 'business' | 'compare';

interface DocumentWordStudioProps {
  tool: ToolManifest;
  loadedFiles: File[];
  initialText?: string;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

const FANCY_MAPS = {
  bold: (s: string) =>
    s.replace(/[A-Za-z0-9]/g, (ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d5d4 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d5ee + code - 97);
      return String.fromCodePoint(0x1d7ec + code - 48);
    }),
  italic: (s: string) =>
    s.replace(/[A-Za-z]/g, (ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d608 + code - 65);
      return String.fromCodePoint(0x1d622 + code - 97);
    }),
  cursive: (s: string) =>
    s.replace(/[A-Za-z]/g, (ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d4d0 + code - 65);
      return String.fromCodePoint(0x1d4ea + code - 97);
    }),
  bubble: (s: string) =>
    s.replace(/[A-Za-z0-9]/g, (ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
      return code === 48 ? '⓪' : String.fromCodePoint(0x2460 + code - 49);
    }),
  smallCaps: (s: string) => {
    const map = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';
    return s.replace(/[a-z]/g, (ch) => map[ch.charCodeAt(0) - 97] || ch);
  },
  strike: (s: string) => [...s].map((c) => `${c}\u0336`).join(''),
};

function isBusinessSlug(slug: string): boolean {
  return (
    slug.includes('invoice') ||
    slug.includes('receipt') ||
    slug.includes('quote') ||
    slug.includes('bill') ||
    slug.includes('expense') ||
    slug.includes('packing') ||
    slug.includes('purchase') ||
    slug.includes('proforma') ||
    slug.includes('credit-note')
  );
}

function defaultWordTab(slug: string): WordTab {
  if (isBusinessSlug(slug)) return 'business';
  if (slug.includes('diff')) return 'compare';
  if (
    slug.includes('case') ||
    slug.includes('fancy') ||
    slug.includes('bold') ||
    slug.includes('italic') ||
    slug.includes('cursive') ||
    slug.includes('bubble') ||
    slug.includes('small-caps') ||
    slug.includes('strike') ||
    slug.includes('upside') ||
    slug.includes('extract') ||
    slug.includes('sort') ||
    slug.includes('duplicate') ||
    slug.includes('clean') ||
    slug.includes('redact') ||
    slug.includes('find-replace')
  ) {
    return 'transform';
  }
  return 'write';
}

export const DocumentWordStudio: React.FC<DocumentWordStudioProps> = ({
  tool,
  loadedFiles,
  initialText,
  onSuccess,
}) => {
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);

  const [tab, setTab] = useState<WordTab>(() => defaultWordTab(tool.slug));
  const [docTitle, setDocTitle] = useState(() =>
    isBusinessSlug(tool.slug) ? tool.name : 'newyear.date Document',
  );
  const [loadedFileError, setLoadedFileError] = useState('');
  const [docText, setDocText] = useState(
    () =>
      initialText ||
      '# Project Brief — Q1 Release\n\nWrite, format, redact, score, or export clean documents strictly inside your browser.\n\n- Zero server uploads (0.00 B outbound)\n- Built-in reading time & ATS keyword scoring\n- Instant 1-click PDF & Markdown export',
  );
  const [compareText, setCompareText] = useState(
    '# Project Brief — Q2 Release\n\nWrite, edit, and export clean documents strictly inside your browser.\n\n- Zero server uploads (0.00 B outbound)\n- Word-style formatting ribbon & table insert',
  );

  // Business Invoice / Receipt state
  const [bizKind, setBizKind] = useState<'INVOICE' | 'QUOTE' | 'PURCHASE ORDER' | 'RECEIPT'>('INVOICE');
  const [currencySym, setCurrencySym] = useState<'$' | '€' | '£' | '₹'>('$');
  const [senderName, setSenderName] = useState('Acme Studio LLC');
  const [clientName, setClientName] = useState('Global Client Inc.');
  const [docNumber, setDocNumber] = useState('INV-2026-1001');
  const [dueDate, setDueDate] = useState('2027-01-15');
  const [lineItems, setLineItems] = useState('Design & Engineering Sprint | 1 | 1200\nBrowser Privacy Audit | 2 | 350');
  const [taxPct, setTaxPct] = useState(0);
  const [discountPct, setDiscountPct] = useState(0);
  const [bizNotes, setBizNotes] = useState('Net 15 · Zero third-party fees');

  // Find/Replace controls
  const [findQuery, setFindQuery] = useState('');
  const [replaceWith, setReplaceWith] = useState('');
  const [findRegex, setFindRegex] = useState(false);

  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportName, setExportName] = useState('');
  const [exportSize, setExportSize] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTab(defaultWordTab(tool.slug));
  }, [tool.slug]);

  // Auto-load dropped text/markdown/html/csv file content into editor
  useEffect(() => {
    const first = loadedFiles[0];
    if (!first) return;
    if (first.type.startsWith('text/') || /\.(md|txt|html?|csv|tex|srt|vtt|log)$/i.test(first.name)) {
      void first
        .slice(0, 262144)
        .text()
        .then((txt) => {
          setDocTitle(first.name.replace(/\.[^.]+$/, ''));
          setDocText(txt);
        })
        .catch(() => {});
    }
  }, [loadedFiles]);

  const metrics = useMemo(() => {
    const words = docText.trim() ? docText.trim().split(/\s+/).length : 0;
    const chars = docText.length;
    const sentences = docText.trim()
      ? docText.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
      : 0;
    const paragraphs = docText.trim()
      ? docText.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
      : 0;
    const readMin = Math.max(1, Math.ceil(words / 225));
    const tokens = Math.max(1, Math.ceil(chars / 4));
    const actionVerbs = (docText.match(/\b(led|built|shipped|reduced|improved|launched|created|designed|managed|delivered)\b/gi) ?? []).length;
    const numericImpact = (docText.match(/\b\d+%|\$\d+|\b\d+x\b/gi) ?? []).length;
    const atsScore = Math.min(100, Math.round(40 + Math.min(30, actionVerbs * 8) + Math.min(30, numericImpact * 10)));
    const passiveHits = (docText.match(/\b(was|were|is|are|been)\s+\w+ed\b/gi) ?? []).length;
    const syllablesApprox = docText.trim()
      ? (docText.toLowerCase().match(/[aeiouy]+/g) ?? []).length
      : 0;
    const avgWordsPerSent = sentences > 0 ? words / sentences : words;
    const avgSylPerWord = words > 0 ? syllablesApprox / words : 1.4;
    const readingEase = Math.max(0, Math.min(100, Math.round(206.835 - 1.015 * avgWordsPerSent - 84.6 * avgSylPerWord)));
    return { words, chars, sentences, paragraphs, readMin, tokens, atsScore, actionVerbs, numericImpact, passiveHits, readingEase };
  }, [docText]);

  const parsedInvoice = useMemo(() => {
    const rows = lineItems
      .split(/\r?\n/)
      .map((l) => l.split('|').map((c) => c.trim()))
      .filter((cols) => cols[0]);
    const items = rows.map((cols) => {
      const qty = Math.max(1, Number(cols[1]) || 1);
      const rate = Math.max(0, Number(cols[2]) || 0);
      return { desc: cols[0], qty, rate, total: qty * rate };
    });
    const subtotal = items.reduce((s, r) => s + r.total, 0);
    const discountAmt = (subtotal * discountPct) / 100;
    const taxable = Math.max(0, subtotal - discountAmt);
    const tax = (taxable * taxPct) / 100;
    return { items, subtotal, discountAmt, tax, grandTotal: taxable + tax };
  }, [lineItems, taxPct, discountPct]);

  const findMatchCount = useMemo(() => {
    if (!findQuery) return 0;
    try {
      if (findRegex) {
        return (docText.match(new RegExp(findQuery, 'g')) ?? []).length;
      }
      return docText.split(findQuery).length - 1;
    } catch {
      return 0;
    }
  }, [docText, findQuery, findRegex]);

  const diffLines = useMemo(() => {
    const a = docText.split(/\r?\n/);
    const b = compareText.split(/\r?\n/);
    const maxLen = Math.max(a.length, b.length);
    return Array.from({ length: maxLen }, (_, idx) => {
      const left = a[idx] ?? '';
      const right = b[idx] ?? '';
      const kind = left === right ? 'same' : !left ? 'added' : !right ? 'removed' : 'changed';
      return { idx: idx + 1, left, right, kind };
    });
  }, [docText, compareText]);

  const applyTransform = (fn: (s: string) => string) => {
    setDocText((prev) => fn(prev));
  };

  const insertSnippet = (snippet: string) => {
    setDocText((prev) => `${prev.replace(/\s+$/, '')}\n${snippet}`);
  };

  React.useEffect(() => {
    const first = loadedFiles[0];
    if (!first) return;
    setLoadedFileError('');
    if (/\.docx$/i.test(first.name)) {
      void first
        .arrayBuffer()
        .then((buf) => {
          const text = extractDocxText(buf);
          if (text) {
            setDocTitle(first.name.replace(/\.[^.]+$/, ''));
            setDocText(text);
          }
        })
        .catch((err) => setLoadedFileError(err instanceof Error ? err.message : 'Unable to parse .docx file.'));
    } else if (first.type.startsWith('text/') || /\.(txt|md|html?|csv|json|log)$/i.test(first.name)) {
      void first.slice(0, 524288).text().then((txt) => {
        setDocTitle(first.name.replace(/\.[^.]+$/, ''));
        setDocText(txt);
      }).catch(() => {});
    }
  }, [loadedFiles]);

  const handleExport = async (format: 'pdf' | 'docx' | 'html' | 'md' | 'txt') => {
    const bodyForPdf =
      tab === 'business'
        ? [
            `${bizKind} · #${docNumber}`,
            `From: ${senderName}`,
            `To: ${clientName}`,
            `Issued: ${new Date().toLocaleDateString()} · Due: ${dueDate}`,
            '',
            'Line Items:',
            ...parsedInvoice.items.map(
              (it) => `• ${it.desc} (Qty ${it.qty} × ${currencySym}${it.rate.toFixed(2)}) = ${currencySym}${it.total.toFixed(2)}`,
            ),
            '',
            `Subtotal: ${currencySym}${parsedInvoice.subtotal.toFixed(2)}`,
            ...(discountPct > 0 ? [`Discount (${discountPct}%): -${currencySym}${parsedInvoice.discountAmt.toFixed(2)}`] : []),
            `Tax (${taxPct}%): ${currencySym}${parsedInvoice.tax.toFixed(2)}`,
            `TOTAL DUE: ${currencySym}${parsedInvoice.grandTotal.toFixed(2)}`,
            ...(bizNotes.trim() ? ['', `Terms & Notes: ${bizNotes.trim()}`] : []),
          ].join('\n')
        : docText;

    let blob: Blob;
    let mime: string;
    const base = (tab === 'business' ? docNumber : docTitle || 'document').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
    const name = `${base}.${format}`;

    if (format === 'pdf') {
      const pdfBytes = await createDocumentPdf(tab === 'business' ? `${tool.name} — ${docNumber}` : docTitle, bodyForPdf);
      mime = 'application/pdf';
      blob = new Blob([pdfBytes as Uint8Array<ArrayBuffer>], { type: mime });
    } else if (format === 'docx') {
      const docxBytes = buildDocxBytes(tab === 'business' ? `${tool.name} — ${docNumber}` : docTitle, bodyForPdf);
      mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      blob = new Blob([docxBytes as Uint8Array<ArrayBuffer>], { type: mime });
    } else if (format === 'html') {
      mime = 'text/html';
      const escaped = bodyForPdf.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${docTitle.replace(/</g, '&lt;')}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:40px auto;line-height:1.6;padding:0 20px;white-space:pre-wrap;}</style></head><body>${escaped}</body></html>`;
      blob = new Blob([html], { type: mime });
    } else {
      mime = format === 'md' ? 'text/markdown' : 'text/plain';
      blob = new Blob([bodyForPdf], { type: mime });
    }

    const url = recordSessionResult({ name, mime, blob, toolId: tool.id });
    setExportUrl(url);
    setExportName(name);
    setExportSize(blob.size);
    onSuccess({
      msg: `Exported ${name} (${Math.round(blob.size / 1024)} KB) cleanly.`,
      inputBytes: bodyForPdf.length,
      outputBytes: blob.size,
      fileHash: `${tool.id}-${blob.size}`,
    });
  };

  return (
    <div className="visual-studio-root">
      {/* Microsoft Word-style Ribbon Mode Bar */}
      <div className="visual-mode-bar" role="tablist" aria-label="Document editor ribbon">
        {(
          [
            ['write', 'Document & Write'],
            ['transform', 'Format & Clean'],
            ['business', 'Invoice & Forms'],
            ['compare', 'Compare / Diff'],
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
      </div>

      {/* Live Document Stats Ribbon */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: '0.72rem',
          color: 'var(--text-secondary)',
          padding: '7px 11px',
          borderRadius: 10,
          background: 'var(--bg-canvas)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <span><strong>{metrics.words}</strong> words</span>
        <span>·</span>
        <span><strong>{metrics.chars}</strong> chars</span>
        <span>·</span>
        <span><strong>{metrics.sentences}</strong> sentences</span>
        <span>·</span>
        <span><strong>~{metrics.readMin} min</strong> read</span>
        <span>·</span>
        <span><strong>~{metrics.tokens}</strong> LLM tokens</span>
        <span>·</span>
        <span>Clarity: <strong>{metrics.readingEase}/100</strong></span>
        <span>·</span>
        <span>Passive hits: <strong style={{ color: metrics.passiveHits > 2 ? 'var(--accent)' : 'var(--success)' }}>{metrics.passiveHits}</strong></span>
        {(tool.intentCategory === 'career' || tool.slug.includes('resume')) && (
          <>
            <span>·</span>
            <span style={{ color: 'var(--success)', fontWeight: 700 }}>
              ATS Score: {metrics.atsScore}/100 ({metrics.actionVerbs} action verbs, {metrics.numericImpact} metrics)
            </span>
          </>
        )}
      </div>

      {tab === 'write' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.72rem' }} onClick={() => insertSnippet('## Section Heading')}>+ Heading</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.72rem' }} onClick={() => insertSnippet('- List item')}>+ Bullet</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.72rem' }} onClick={() => insertSnippet('| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |')}>+ Table</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.72rem' }} onClick={() => insertSnippet('> Key note or callout')}>+ Quote</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.72rem' }} onClick={() => applyTransform((s) => s.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL REDACTED]').replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)\d{3}[\s-]?\d{4}/g, '[PHONE REDACTED]'))}>
              Scrub Emails/Phones
            </button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.72rem' }} onClick={() => applyTransform((s) => s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim())}>
              Clean Extra Spaces
            </button>
          </div>
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Document title..."
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: 8,
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontWeight: 700,
              fontSize: '0.92rem',
            }}
          />
          <textarea
            rows={9}
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            style={{
              width: '100%',
              padding: 12,
              borderRadius: 10,
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.84rem',
              lineHeight: 1.6,
              resize: 'vertical',
            }}
          />
        </div>
      )}

      {tab === 'transform' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform((s) => s.toUpperCase())}>UPPERCASE</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform((s) => s.toLowerCase())}>lowercase</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform((s) => s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()))}>Title Case</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform((s) => Array.from(new Set(s.split(/\r?\n/))).join('\n'))}>Dedupe Lines</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform((s) => s.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n'))}>Sort A-Z</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform((s) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n'))}>Clean Empty Lines</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform(FANCY_MAPS.bold)}>𝗕𝗼𝗹𝗱</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform(FANCY_MAPS.italic)}>𝘐𝘵𝘢𝘭𝘪𝘤</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform(FANCY_MAPS.cursive)}>𝒞𝓊𝓇𝓈𝒾𝓋𝑒</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform(FANCY_MAPS.smallCaps)}>ꜱᴍᴀʟʟ ᴄᴀᴘꜱ</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform(FANCY_MAPS.bubble)}>Ⓑⓤⓑⓑⓛⓔ</button>
            <button type="button" className="pill-btn" style={{ height: 27, fontSize: '0.71rem' }} onClick={() => applyTransform(FANCY_MAPS.strike)}>S̶t̶r̶i̶k̶e̶</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder={findRegex ? 'RegEx pattern...' : 'Find text...'}
              style={{ flex: 1, minWidth: 120, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}
            />
            <input
              type="text"
              value={replaceWith}
              onChange={(e) => setReplaceWith(e.target.value)}
              placeholder="Replace with..."
              style={{ flex: 1, minWidth: 120, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}
            />
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <input type="checkbox" checked={findRegex} onChange={(e) => setFindRegex(e.target.checked)} />
              RegEx
            </label>
            {findQuery && (
              <span className="mono" style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                {findMatchCount} matches
              </span>
            )}
            <button
              type="button"
              className="pill-btn-primary"
              style={{ height: 29, fontSize: '0.73rem' }}
              onClick={() => {
                if (!findQuery) return;
                if (findRegex) {
                  try {
                    const rx = new RegExp(findQuery, 'g');
                    applyTransform((s) => s.replace(rx, replaceWith));
                  } catch {
                    // ignore invalid regex
                  }
                } else {
                  applyTransform((s) => s.split(findQuery).join(replaceWith));
                }
              }}
            >
              Replace All
            </button>
          </div>
          <textarea
            rows={7}
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            style={{ width: '100%', padding: 10, borderRadius: 9, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}
          />
        </div>
      )}

      {tab === 'business' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {(['INVOICE', 'QUOTE', 'PURCHASE ORDER', 'RECEIPT'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={bizKind === k ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 26, fontSize: '0.7rem', padding: '0 8px' }}
                onClick={() => setBizKind(k)}
              >
                {k}
              </button>
            ))}
            <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4 }}>
              {(['$', '€', '£', '₹'] as const).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className={currencySym === sym ? 'pill-btn-primary' : 'pill-btn'}
                  style={{ height: 26, fontSize: '0.72rem', padding: '0 8px' }}
                  onClick={() => setCurrencySym(sym)}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Document #
              <input type="text" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              From (Business)
              <input type="text" value={senderName} onChange={(e) => setSenderName(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Bill To (Client)
              <input type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Due Date
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Discount (%)
              <input type="number" min={0} max={90} value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value) || 0)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Tax (%)
              <input type="number" min={0} max={50} value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value) || 0)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
          </div>
          <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
            Line Items (Description | Qty | Rate per line):
            <textarea
              rows={4}
              value={lineItems}
              onChange={(e) => setLineItems(e.target.value)}
              style={{ width: '100%', padding: 8, borderRadius: 8, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.8rem' }}
            />
          </label>
          <input
            type="text"
            value={bizNotes}
            onChange={(e) => setBizNotes(e.target.value)}
            placeholder="Terms & payment notes..."
            style={{ width: '100%', padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.76rem' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: '0.82rem', fontWeight: 700, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <span>Items: {parsedInvoice.items.length}</span>
            <span>Subtotal: {currencySym}{parsedInvoice.subtotal.toFixed(2)}</span>
            {discountPct > 0 && <span>Disc: -{currencySym}{parsedInvoice.discountAmt.toFixed(2)}</span>}
            <span>Total Due: {currencySym}{parsedInvoice.grandTotal.toFixed(2)}</span>
          </div>
        </div>
      )}

      {tab === 'compare' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
            <textarea rows={5} value={docText} onChange={(e) => setDocText(e.target.value)} placeholder="Original version..." style={{ padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }} />
            <textarea rows={5} value={compareText} onChange={(e) => setCompareText(e.target.value)} placeholder="Revised version..." style={{ padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }} />
          </div>
          <div style={{ maxHeight: 170, overflow: 'auto', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', padding: 6, fontSize: '0.74rem' }}>
            {diffLines.map((d) => (
              <div
                key={d.idx}
                style={{
                  padding: '2px 6px',
                  background: d.kind === 'changed' || d.kind === 'added' ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <strong>L{d.idx}:</strong> {d.kind === 'same' ? d.left : `- ${d.left}  →  + ${d.right}`}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Export Bar */}
      {loadedFileError && <div style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>{loadedFileError}</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="pill-btn-primary" onClick={() => void handleExport('pdf')}>
            Save &amp; Download PDF
          </button>
          <button type="button" className="pill-btn" onClick={() => void handleExport('docx')}>Word (.docx)</button>
          <button type="button" className="pill-btn" onClick={() => void handleExport('md')}>Markdown (.md)</button>
          <button type="button" className="pill-btn" onClick={() => void handleExport('html')}>HTML</button>
          <button type="button" className="pill-btn" onClick={() => void handleExport('txt')}>TXT</button>
          <button
            type="button"
            className="pill-btn"
            onClick={() => {
              void navigator.clipboard?.writeText(docText);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }}
          >
            {copied ? 'Copied!' : 'Copy Text'}
          </button>
        </div>

        {exportUrl && (
          <a href={exportUrl} download={exportName} className="pill-btn" style={{ borderColor: 'var(--success-border)', color: 'var(--success)', textDecoration: 'none' }}>
            Download {exportName} ({Math.max(1, Math.round(exportSize / 1024))} KB)
          </a>
        )}
      </div>
    </div>
  );
};

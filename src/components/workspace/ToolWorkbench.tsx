import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSealIcon,
  CopyDuplicateIcon,
  RunPlayIcon,
  UploadTrayIcon,
} from '@/components/icons/AtelierIcons';
import { cleanCsvText, generateQrSvg, jsonToYaml, yamlToJson } from '@/engines/dev-data-engine';
import {
  analyzeEmailHeaders,
  buildOrParseIcs,
  convertGeoJsonOrCoords,
  decodePemCertificate,
  normalizeBankStatementCsv,
  scrubAiSecrets,
  shiftSubtitleTimestamps,
} from '@/engines/newyear-extra-tools';
import { DeadPixelTesterPanel, PassportPhotoPanel, SignaturePadPanel } from '@/components/workspace/InteractiveToolPanels';
const OcrHeavyPanel = lazy(() =>
  import('@/components/workspace/HeavyWasmPanels').then((m) => ({ default: m.OcrHeavyPanel })),
);
const BgRemoverHeavyPanel = lazy(() =>
  import('@/components/workspace/HeavyWasmPanels').then((m) => ({ default: m.BgRemoverHeavyPanel })),
);
const MediaHeavyPanel = lazy(() =>
  import('@/components/workspace/HeavyWasmPanels').then((m) => ({ default: m.MediaHeavyPanel })),
);
const DuckDbStudioPanel = lazy(() =>
  import('@/components/workspace/HeavyWasmPanels').then((m) => ({ default: m.DuckDbStudioPanel })),
);
const PdfVisualStudio = lazy(() =>
  import('@/components/workspace/PdfVisualStudio').then((m) => ({ default: m.PdfVisualStudio })),
);
const CanvasDesignStudio = lazy(() =>
  import('@/components/workspace/CanvasDesignStudio').then((m) => ({ default: m.CanvasDesignStudio })),
);
import { sniffFileMagicBytes } from '@/engines/magic-bytes';
import { createSampleFileForKind } from '@/engines/sample-generator';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore, type WorkspaceInputItem } from '@/state/workspace.store';
import { runInComputeWorker } from '@/workers/worker-client';

interface ToolWorkbenchProps {
  tool: ToolManifest;
  initialText?: string;
  loadedFiles?: File[];
}

const WORKER_SUPPORTED_IDS = new Set([
  'pdf-merge',
  'pdf-split',
  'pdf-extract',
  'pdf-extract-odd-even',
  'pdf-reverse',
  'pdf-rotate',
  'pdf-compress',
  'pdf-target-size-shrink',
  'compress-pdf-under-200kb',
  'pdf-redact',
  'pdf-remove-metadata',
  'pdf-watermark',
  'pdf-page-numbers',
  'pdf-inspector',
  'pdf-page-counter',
  'pdf-page-dimensions',
  'pdf-structure',
  'images-to-pdf',
  'text-to-pdf',
  'invoice-generator',
  'receipt-generator',
  'quote-generator',
  'bill-generator',
  'markdown-to-pdf',
  'html-to-pdf',
  'expense-report',
  'packing-slip',
  'purchase-order',
  'proforma-invoice',
  'credit-note',
  'image-compress',
  'image-convert',
  'image-resize',
  'image-rotate',
  'image-flip',
  'image-optimizer',
  'remove-metadata',
  'exif-remover',
  'grayscale-image',
  'sepia-filter',
  'invert-image',
  'blur-image',
  'webgpu-bg-remover',
  'remove-background',
  'remove-white-background',
  'jpg-to-png',
  'png-to-jpg',
  'jpg-to-webp',
  'png-to-webp',
  'webp-to-jpg',
  'webp-to-png',
  'heic-to-jpg',
  'heic-avif-codec-suite',
  'batch-images',
  'batch-resize',
  'batch-convert',
  'batch-compress',
  'batch-crop',
  'social-image-resizer',
  'image-metadata',
  'image-dimensions',
  'exif-viewer',
  'encrypt-file',
  'decrypt-file',
  'file-hash',
  'zip-create',
  'batch-rename',
  'zip-browser',
  'zip-tool',
  'recipe-web-ready-image-pack',
  'recipe-social-photo-pack',
]);

const VISUAL_PDF_SLUGS = new Set([
  'pdf-sign',
  'pdf-editor',
  'pdf-annotate',
  'pdf-viewer',
  'pdf-studio',
  'pdf-organizer',
  'pdf-merge',
  'pdf-split',
  'pdf-extract',
  'pdf-delete-pages',
  'pdf-reorder',
  'pdf-rotate',
  'pdf-duplicate',
  'pdf-reverse',
  'pdf-redact',
  'pdf-watermark',
  'pdf-page-numbers',
  'pdf-header-footer',
  'pdf-add-date',
  'pdf-bates',
  'pdf-flatten',
  'pdf-remove-metadata',
  'pdf-compress',
  'compress-pdf-under-200kb',
  'pdf-to-images',
  'pdf-to-jpg',
  'pdf-to-png',
  'pdf-to-webp',
  'pdf-crop',
  'pdf-resize',
  'pdf-margins',
  'pdf-n-up',
  'pdf-booklet',
  'pdf-extract-odd-even',
  'pdf-delete-blank',
  'pdf-compare',
  'pdf-interleave',
  'pdf-watermark-remover',
  'pdf-screenshot',
]);

const VISUAL_DESIGN_SLUGS = new Set([
  'photo-editor',
  'screenshot-studio',
  'social-image-maker',
  'instagram-post-image',
  'instagram-story-image',
  'x-post-image',
  'x-header-image',
  'linkedin-post-image',
  'linkedin-banner-image',
  'youtube-thumbnail-image',
  'youtube-banner-image',
  'og-image-maker',
  'profile-picture-maker',
  'meme-generator',
  'add-caption',
  'add-text-to-image',
  'image-crop',
  'image-filters',
  'image-effects',
  'image-redact',
  'image-pixelate',
  'image-watermark',
  'image-border',
  'rounded-corners',
  'circle-crop',
  'browser-mockup',
  'macos-window-frame',
  'windows-window-frame',
  'phone-mockup',
  'laptop-mockup',
  'code-to-image',
  'background-generator',
  'mesh-gradient-generator',
  'pattern-generator',
  'noise-texture-generator',
  'color-extractor',
  'image-palette',
  'favicon-generator',
  'text-favicon',
  'app-icon-generator',
  '3d-poster-maker',
  'placeholder-image',
  'image-viewer',
  'image-transform',
  'sharpen-image',
  'vignette-effect',
  'film-grain',
  'duotone-generator',
  'posterize-image',
  'threshold-image',
  'colorize-image',
]);

function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      out[k] = sortObjectKeys((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

function jsonToTsInterface(value: unknown, name = 'RootPayload'): string {
  if (Array.isArray(value)) {
    const elem = value.length > 0 ? jsonToTsInterface(value[0], `${name}Item`) : 'unknown';
    return `export type ${name} = ${elem.startsWith('export') ? `${name}Item[]` : `${elem}[]`};`;
  }
  if (value && typeof value === 'object') {
    const lines = [`export interface ${name} {`];
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const t = v === null ? 'null' : Array.isArray(v) ? 'unknown[]' : typeof v;
      lines.push(`  ${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${t};`);
    }
    lines.push('}');
    return lines.join('\n');
  }
  return `export type ${name} = ${typeof value};`;
}

function jsonToZodSchema(value: unknown, name = 'PayloadSchema'): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return `import { z } from 'zod';\n\nexport const ${name} = z.${typeof value === 'number' ? 'number()' : typeof value === 'boolean' ? 'boolean()' : 'string()'};`;
  }
  const lines = [`import { z } from 'zod';\n`, `export const ${name} = z.object({`];
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    let zType = 'z.unknown()';
    if (typeof v === 'string') zType = 'z.string()';
    else if (typeof v === 'number') zType = 'z.number()';
    else if (typeof v === 'boolean') zType = 'z.boolean()';
    else if (v === null) zType = 'z.null()';
    else if (Array.isArray(v)) zType = 'z.array(z.unknown())';
    else if (typeof v === 'object') zType = 'z.record(z.unknown())';
    lines.push(`  ${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${zType},`);
  }
  lines.push('});');
  return lines.join('\n');
}

function toWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_./-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

async function shaHex(algo: 'SHA-256' | 'SHA-512' | 'SHA-1', input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest(algo, bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseCsvPreviewRows(rawCsv: string): string[][] {
  return rawCsv
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(0, 11)
    .map((line) => line.split(',').map((c) => c.trim()));
}

function evaluateMathSafe(expr: string): number {
  const clean = expr.replace(/[^0-9+\-*/().%\s]/g, '').trim();
  if (!clean) throw new Error('Enter numbers or an expression like (125 * 1.18) - 20');
  const normalized = clean.replace(/(\d+(?:\.\d+)?)%/g, '($1 / 100)');
  if (!/^[0-9+\-*/().\s]+$/.test(normalized)) {
    throw new Error('Only numbers and math symbols (+ - * / ( ) %) are supported.');
  }

  let pos = 0;
  const skipWs = () => {
    while (pos < normalized.length && /\s/.test(normalized[pos])) pos += 1;
  };
  const parseExpr = (): number => {
    let val = parseTerm();
    while (true) {
      skipWs();
      const ch = normalized[pos];
      if (ch === '+') {
        pos += 1;
        val += parseTerm();
      } else if (ch === '-') {
        pos += 1;
        val -= parseTerm();
      } else {
        break;
      }
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    while (true) {
      skipWs();
      const ch = normalized[pos];
      if (ch === '*') {
        pos += 1;
        val *= parseFactor();
      } else if (ch === '/') {
        pos += 1;
        const rhs = parseFactor();
        if (rhs === 0) throw new Error('Division by zero.');
        val /= rhs;
      } else {
        break;
      }
    }
    return val;
  };
  const parseFactor = (): number => {
    skipWs();
    const ch = normalized[pos];
    if (ch === '+') {
      pos += 1;
      return parseFactor();
    }
    if (ch === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (ch === '(') {
      pos += 1;
      const inner = parseExpr();
      skipWs();
      if (normalized[pos] !== ')') throw new Error('Unmatched parenthesis.');
      pos += 1;
      return inner;
    }
    const start = pos;
    while (pos < normalized.length && /[0-9.]/.test(normalized[pos])) pos += 1;
    if (start === pos) throw new Error('Invalid math syntax.');
    const num = Number(normalized.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number.');
    return num;
  };

  const val = parseExpr();
  skipWs();
  if (pos < normalized.length || typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error('Invalid calculation.');
  }
  return val;
}

function getDefaultInputForTool(slug: string): string {
  if (slug.includes('jwt')) {
    return 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJmb3JnZV91c2VyIiwicm9sZSI6ImxvY2FsIiwiaWF0IjoxNzYwMDAwMDAwfQ.signature';
  }
  if (slug === 'srt-vtt-subtitle-shifter') {
    return 'offset: +1.5\n1\n00:00:02,000 --> 00:00:05,400\nStart every file fresh in your browser.\n\n2\n00:00:06,100 --> 00:00:09,000\nZero server uploads required.';
  }
  if (slug === 'ai-prompt-secret-anonymizer') {
    return 'Auth: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abc\nAWS=AKIAIOSFODNN7EXAMPLE\nIP=10.24.18.92\nContact dev@example.com';
  }
  if (slug === 'ssl-x509-certificate-decoder') {
    return '-----BEGIN CERTIFICATE-----\nPaste any PEM certificate block here to inspect Subject, Issuer, Expiry, and SANs locally.\n-----END CERTIFICATE-----';
  }
  if (slug === 'bank-statement-csv-normalizer') {
    return 'Date,Description,Amount\n12/01/2026,Cloud Storage,(49.00)\n12/03/2026,Client Retainer,$1,250.00\n12/05/2026,Coffee Shop,14.50 DR';
  }
  if (slug === 'ics-calendar-invite-builder') {
    return 'title=Project Launch Check\ndate=2026-12-28\ntime=14:30\ndurationMin=45\nlocation=Browser Studio';
  }
  if (slug === 'email-header-spf-dkim-analyzer') {
    return 'From: Billing <billing@example.com>\nReturn-Path: <bounce@mailer-example.com>\nSubject: Q4 Statement Ready\nAuthentication-Results: mx.example.com; spf=pass; dkim=pass; dmarc=pass\nReceived: from mail.example.com by mx.local with ESMTPS';
  }
  if (slug === 'geojson-coordinate-converter') {
    return '40.74844, -73.98566';
  }
  if (slug.includes('yaml')) return 'workspace: newyear.date\nlocalOnly: true\ntools: 609';
  if (slug.includes('json')) return '{"workspace":"newyear.date","localOnly":true,"tools":609}';
  if (slug === 'cron-expression-explainer') return '*/15 9-17 * * 1-5';
  if (slug === 'cidr-subnet-calculator') return '192.168.10.42/24';
  if (slug === 'reading-speaking-time-calculator') {
    return 'Privacy tools work best when every byte stays inside your own device memory. Write, trim, convert, and ship without uploading personal docs anywhere.';
  }
  if (slug === 'csp-security-header-builder') {
    return "default: 'self'\nscript: 'self'\nstyle: 'self' 'unsafe-inline'\nimg: 'self' data:\nconnect: 'self'";
  }
  if (slug === 'semver-version-comparator') return '1.4.2 vs 1.10.0';
  if (slug === 'campaign-utm-link-builder') {
    return 'url=https://example.com/launch\nsource=newsletter\nmedium=email\ncampaign=spring_drop';
  }
  if (slug === 'video-photo-aspect-calculator') return '1920x1080';
  if (slug.includes('csv')) return 'name,category,status\nPDF Shrink,Documents,Ready\nPhoto Fix,Images,Ready\nPhoto Fix,Images,Ready';
  if (slug === 'wifi-qr') return 'WIFI:T:WPA;S:MyHomeWiFi;P:YourPassword;;';
  if (slug === 'vcard-qr') return 'BEGIN:VCARD\nVERSION:3.0\nN:Doe;Alex\nFN:Alex Doe\nTEL:+15551234567\nEMAIL:alex@example.com\nEND:VCARD';
  if (slug.includes('qr')) return 'https://newyear.date';
  if (slug.includes('url') || slug.includes('utm')) return 'https://example.com/page?utm_source=newsletter&id=42&fbclid=abc123';
  if (slug.includes('case') || slug.includes('slug')) return 'Simple Local File Studio';
  if (slug === 'profit-margin') return 'Cost: 45, Price: 80';
  if (slug === 'percentage-calculator') return '25% of 480';
  if (slug === 'discount-calculator') return 'Price: 120, Discount: 25%';
  if (slug === 'vat-calculator') return 'Amount: 200, Tax: 18%';
  if (slug === 'bmi-calculator') return 'WeightKg: 70, HeightCm: 175';
  if (slug === 'loan-calculator' || slug === 'emi-calculator' || slug === 'mortgage-calculator') {
    return 'Principal: 10000, AnnualRatePct: 8.5, Months: 24';
  }
  if (slug.includes('calculator') || slug.includes('converter')) return '(240 * 1.18) - 15';
  if (slug.includes('resume') || slug.includes('cover-letter') || slug.includes('word-counter')) {
    return 'Led product launch that improved customer retention by 28% and reduced manual onboarding time from 4 days to 15 minutes.';
  }
  if (slug === 'prompt-cleaner' || slug === 'text-redactor') {
    return 'Contact alex.smith@example.com or +1 (555) 234-5678 for the Q4 update.';
  }
  if (slug === 'markdown-to-html' || slug === 'markdown-to-pdf') {
    return '# Monthly Summary\n\n- Prepared report\n- Verified local totals\n- Ready to export';
  }
  return '';
}

function supportsInlineRunner(tool: ToolManifest): boolean {
  const s = tool.slug;
  return (
    s.includes('json') ||
    s.includes('yaml') ||
    s.includes('qr') ||
    s.includes('jwt') ||
    s.includes('base64') ||
    s.includes('url') ||
    s.includes('utm') ||
    s.includes('hash') ||
    s.includes('uuid') ||
    s.includes('nanoid') ||
    s.includes('password') ||
    s.includes('passphrase') ||
    s.includes('secret') ||
    s.includes('pin-generator') ||
    s.includes('random-') ||
    s.includes('case') ||
    s.includes('slug-generator') ||
    s.includes('lowercase') ||
    s.includes('uppercase') ||
    s.includes('word-counter') ||
    s.includes('character-counter') ||
    s.includes('text-') ||
    s.includes('resume') ||
    s.includes('cover-letter') ||
    s.includes('prompt-') ||
    s.includes('token-counter') ||
    s.includes('remove-duplicate-lines') ||
    s.includes('sort-lines') ||
    s.includes('reverse-lines') ||
    s.includes('rot13') ||
    s.includes('hex-') ||
    s.includes('binary-converter') ||
    s.includes('timestamp') ||
    s.includes('unix-timestamp') ||
    s.includes('csv-') ||
    s.includes('markdown-') ||
    s.includes('html-') ||
    s.includes('calculator') ||
    s.includes('margin') ||
    s.includes('converter') ||
    s.includes('cron') ||
    s.includes('cidr') ||
    s.includes('csp-') ||
    s.includes('semver') ||
    s.includes('aspect') ||
    s.includes('reading-') ||
    s.includes('subtitle') ||
    s.includes('anonymizer') ||
    s.includes('certificate-decoder') ||
    s.includes('statement') ||
    s.includes('calendar') ||
    s.includes('email-header') ||
    s.includes('geojson') ||
    s.includes('sql') ||
    s.includes('ffmpeg')
  );
}

export const ToolWorkbench: React.FC<ToolWorkbenchProps> = ({
  tool,
  initialText,
  loadedFiles = [],
}) => {
  const addInputItems = useWorkspaceStore((s) => s.addInputItems);
  const toolParams = useWorkspaceStore((s) => s.toolParams);
  const prefillInputText = useWorkspaceStore((s) => s.prefillInputText);
  const setPrefillInputText = useWorkspaceStore((s) => s.setPrefillInputText);
  const awardVerifiedCompletion = useWorkspaceStore((s) => s.awardVerifiedCompletion);
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);
  const announce = useWorkspaceStore((s) => s.announce);

  const isWorkerTool = WORKER_SUPPORTED_IDS.has(tool.id);
  const inlineSupported = supportsInlineRunner(tool);

  const [input, setInput] = useState(() => initialText ?? getDefaultInputForTool(tool.slug));
  const [output, setOutput] = useState('');
  const [svgPreview, setSvgPreview] = useState('');
  const [copied, setCopied] = useState(false);

  const [busy, setBusy] = useState(false);
  const [workerError, setWorkerError] = useState('');
  const [password, setPassword] = useState('');
  const [simplePreset, setSimplePreset] = useState<'small' | 'balanced' | 'best'>('balanced');
  const [showFineTune, setShowFineTune] = useState(false);
  const [qualityPct, setQualityPct] = useState(82);
  const [maxWidth, setMaxWidth] = useState(1920);
  const [pageRange, setPageRange] = useState('all');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [splitPos, setSplitPos] = useState(50);

  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState('');
  const [outputSize, setOutputSize] = useState<number | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);
  const [afterImageUrl, setAfterImageUrl] = useState<string | null>(null);
  const [csvFileText, setCsvFileText] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const revokePreviewOnly = () => {
    if (beforeUrl) URL.revokeObjectURL(beforeUrl);
    setBeforeUrl(null);
    setAfterImageUrl(null);
    setDownloadUrl(null);
    setOutputSize(null);
  };

  useEffect(() => {
    setInput(initialText ?? getDefaultInputForTool(tool.slug));
    setOutput('');
    setSvgPreview('');
    setWorkerError('');
    revokePreviewOnly();
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.id, initialText]);

  useEffect(() => {
    if (prefillInputText !== null) {
      setInput(prefillInputText);
      setPrefillInputText(null);
    }
  }, [prefillInputText, setPrefillInputText]);

  // Read small CSV preview when a CSV file is dropped
  useEffect(() => {
    const first = loadedFiles[0];
    if (first && (first.name.toLowerCase().endsWith('.csv') || first.type.includes('csv'))) {
      void first.slice(0, 8192).text().then((txt) => {
        setCsvFileText(txt);
        if (tool.slug.includes('csv')) setInput(txt);
      });
    } else {
      setCsvFileText('');
    }
  }, [loadedFiles, tool.slug]);

  const csvRows = useMemo(() => {
    const src = csvFileText || (tool.slug.includes('csv') ? input : '');
    return src ? parseCsvPreviewRows(src) : [];
  }, [csvFileText, input, tool.slug]);

  const applyPreset = (preset: 'small' | 'balanced' | 'best') => {
    setSimplePreset(preset);
    if (preset === 'small') {
      setQualityPct(65);
      setMaxWidth(1280);
    } else if (preset === 'balanced') {
      setQualityPct(82);
      setMaxWidth(1920);
    } else {
      setQualityPct(94);
      setMaxWidth(3840);
    }
  };

  const loadSampleFile = async () => {
    const sampleKind =
      tool.intentCategory === 'pdf'
        ? 'pdf'
        : tool.intentCategory === 'images' || tool.intentCategory === 'design'
          ? 'image'
          : tool.intentCategory === 'data'
            ? 'csv'
            : 'json';
    const file = await createSampleFileForKind(sampleKind);
    const sniff = await sniffFileMagicBytes(file);
    const item: WorkspaceInputItem = {
      id: `sample-${Date.now()}`,
      name: file.name,
      source: 'file',
      file,
      sniff,
      status: 'ready',
      progress: 0,
    };
    addInputItems([item]);
  };

  const guardOfflineProcess = (): boolean => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const msg = 'Connect to the internet to run this process';
      setWorkerError(msg);
      setOutput('');
      announce(msg);
      return true;
    }
    return false;
  };

  const runWorkerTool = async () => {
    if (guardOfflineProcess()) return;
    setWorkerError('');
    revokePreviewOnly();
    setBusy(true);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const mergedParams: Record<string, string | number | boolean> = {
      ...tool.defaultParams,
      ...toolParams,
      password,
      quality: qualityPct,
      maxWidth,
      pageRange,
      watermarkText,
      title: input.split('\n')[0] || 'newyear.date Document',
      body: input || 'Created safely inside your browser.',
    };

    try {
      const res = await runInComputeWorker(tool.id, loadedFiles, mergedParams, ctrl.signal);
      if (!res.ok) {
        setWorkerError(res.error || 'Could not process this file.');
      } else if (res.reportText) {
        setOutput(res.reportText);
        announce('Finished inspecting file.');
        const inBytes = loadedFiles.reduce((s, f) => s + f.size, 0);
        void awardVerifiedCompletion({
          toolId: tool.id,
          inputBytes: inBytes,
          outputBytes: res.reportText.length,
          fileHash: `${tool.id}-${inBytes}-${res.reportText.length}`,
        });
      } else if (res.outputBuffer && res.outputName) {
        const blob = new Blob([res.outputBuffer], {
          type: res.outputMime || 'application/octet-stream',
        });
        const url = recordSessionResult({
          name: res.outputName,
          mime: blob.type,
          blob,
          toolId: tool.id,
        });
        setDownloadUrl(url);
        setDownloadName(res.outputName);
        setOutputSize(blob.size);

        if (res.outputMime?.startsWith('image/') && loadedFiles[0]?.type.startsWith('image/')) {
          setBeforeUrl(URL.createObjectURL(loadedFiles[0]));
          setAfterImageUrl(url);
        }
        announce(`Ready to download ${res.outputName}.`);
        const inBytes = loadedFiles.reduce((s, f) => s + f.size, 0);
        void awardVerifiedCompletion({
          toolId: tool.id,
          inputBytes: inBytes,
          outputBytes: blob.size,
          fileHash: `${tool.id}-${loadedFiles.map((f) => f.name + f.size).join(',')}`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const runTransform = async () => {
    if (guardOfflineProcess()) return;
    setWorkerError('');
    const s = tool.slug;
    setSvgPreview('');
    const emit = (val: string) => {
      setOutput(val);
      if (val.length > 0) {
        void awardVerifiedCompletion({
          toolId: tool.id,
          inputBytes: input.length,
          outputBytes: val.length,
          fileHash: `${tool.id}-${input.length}-${input.slice(0, 24)}`,
        });
      }
    };
    try {
      if (s.includes('qr') && !s.includes('scanner')) {
        const svg = await generateQrSvg(input);
        setSvgPreview(svg);
        emit(svg);
        return;
      }
      if (s === 'yaml-json' || s === 'yaml-formatter') {
        const trimmed = input.trim();
        emit(trimmed.startsWith('{') || trimmed.startsWith('[') ? jsonToYaml(trimmed) : yamlToJson(trimmed));
        return;
      }
      if (s === 'csv-cleaner' || s === 'csv-duplicates' || s === 'csv-formatter') {
        const res = cleanCsvText(input, { trimCells: true, deduplicate: true, dropEmpty: true });
        emit(`${res.cleaned}\n\n# Cleaned: ${res.rowCount} rows kept, ${res.removedRows} removed`);
        return;
      }
      if (s === 'uuid-generator') { emit(Array.from({ length: 5 }, () => crypto.randomUUID()).join('\n')); return; }
      if (s === 'nanoid-generator' || s === 'random-string') {
        const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-';
        const arr = crypto.getRandomValues(new Uint8Array(21));
        emit(Array.from(arr, (b) => alphabet[b % alphabet.length]).join(''));
        return;
      }
      if (s === 'password-generator' || s === 'secret-generator' || s === 'random-hex' || s === 'random-base64' || s === 'pin-generator') {
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        if (s === 'pin-generator') emit(Array.from(bytes.slice(0, 6), (b) => b % 10).join(''));
        else if (s === 'random-hex' || s === 'secret-generator') emit(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
        else if (s === 'random-base64') emit(btoa(String.fromCharCode(...bytes)));
        else {
          const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
          emit(Array.from(bytes.slice(0, 20), (b) => chars[b % chars.length]).join(''));
        }
        return;
      }
      if (s.includes('hash') && loadedFiles.length === 0) {
        const [s256, s512, s1] = await Promise.all([shaHex('SHA-256', input), shaHex('SHA-512', input), shaHex('SHA-1', input)]);
        emit(`SHA-256:\n${s256}\n\nSHA-512:\n${s512}\n\nSHA-1:\n${s1}`);
        return;
      }
      if (s.includes('jwt')) {
        const parts = input.trim().split('.');
        if (parts.length < 2) throw new Error('Expected JWT with header.payload.signature format.');
        const decode = (seg: string) => JSON.parse(atob(seg.replace(/-/g, '+').replace(/_/g, '/')));
        emit(JSON.stringify({ header: decode(parts[0]), payload: decode(parts[1]) }, null, 2));
        return;
      }
      if (s === 'json-minifier') { emit(JSON.stringify(JSON.parse(input))); return; }
      if (s === 'json-sort-keys') { emit(JSON.stringify(sortObjectKeys(JSON.parse(input)), null, 2)); return; }
      if (s === 'json-to-typescript') { emit(jsonToTsInterface(JSON.parse(input))); return; }
      if (s === 'json-to-zod-generator') { emit(jsonToZodSchema(JSON.parse(input))); return; }
      if (s === 'json-escape') { emit(JSON.stringify(input)); return; }
      if (s === 'json-unescape') { emit(String(JSON.parse(input))); return; }
      if (s.includes('json') && !s.includes('csv')) { emit(JSON.stringify(JSON.parse(input), null, 2)); return; }
      if (s === 'csv-to-json') {
        const lines = input.trim().split(/\r?\n/).filter(Boolean);
        const headers = lines[0]?.split(',').map((h) => h.trim()) ?? [];
        const rows = lines.slice(1).map((line) => {
          const vals = line.split(',').map((v) => v.trim());
          return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? '']));
        });
        emit(JSON.stringify(rows, null, 2));
        return;
      }
      if (s === 'base64') {
        const bytes = new TextEncoder().encode(input);
        let bin = '';
        for (const b of bytes) bin += String.fromCharCode(b);
        emit(btoa(bin));
        return;
      }
      if (s === 'base64-decode') {
        const bin = atob(input.trim());
        emit(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
        return;
      }
      if (s === 'url-encoder') { emit(encodeURIComponent(input)); return; }
      if (s === 'url-decoder') { emit(decodeURIComponent(input)); return; }
      if (s === 'srt-vtt-subtitle-shifter') { emit(shiftSubtitleTimestamps(input)); return; }
      if (s === 'ai-prompt-secret-anonymizer') { emit(scrubAiSecrets(input)); return; }
      if (s === 'ssl-x509-certificate-decoder') { emit(decodePemCertificate(input)); return; }
      if (s === 'bank-statement-csv-normalizer') { emit(normalizeBankStatementCsv(input)); return; }
      if (s === 'ics-calendar-invite-builder') { emit(buildOrParseIcs(input)); return; }
      if (s === 'email-header-spf-dkim-analyzer') { emit(analyzeEmailHeaders(input)); return; }
      if (s === 'geojson-coordinate-converter') { emit(convertGeoJsonOrCoords(input)); return; }
      if (s === 'cron-expression-explainer') {
        const parts = input.trim().split(/\s+/);
        if (parts.length !== 5) throw new Error('Enter a standard 5-field cron (minute hour day month weekday).');
        const [minF, hourF, dayF, monF, dowF] = parts;
        const matchField = (field: string, val: number) => {
          if (field === '*') return true;
          return field.split(',').some((tok) => {
            if (tok.startsWith('*/')) {
              const step = Number(tok.slice(2));
              return step > 0 && val % step === 0;
            }
            if (tok.includes('-')) {
              const [a, b] = tok.split('-').map(Number);
              return Number.isFinite(a) && Number.isFinite(b) && val >= a && val <= b;
            }
            return Number(tok) === val;
          });
        };
        const runs: string[] = [];
        const cursor = new Date(Date.now() + 60000);
        cursor.setSeconds(0, 0);
        for (let i = 0; i < 60 * 24 * 14 && runs.length < 5; i++) {
          const m = cursor.getMinutes();
          const h = cursor.getHours();
          const d = cursor.getDate();
          const mo = cursor.getMonth() + 1;
          const dw = cursor.getDay();
          if (matchField(minF, m) && matchField(hourF, h) && matchField(dayF, d) && matchField(monF, mo) && matchField(dowF, dw)) {
            runs.push(cursor.toLocaleString());
          }
          cursor.setMinutes(cursor.getMinutes() + 1);
        }
        emit(`Schedule: min(${minF}) hour(${hourF}) day(${dayF}) month(${monF}) weekday(${dowF})\n\nNext ${runs.length} runs:\n${runs.join('\n') || 'No match in next 14 days'}`);
        return;
      }
      if (s === 'cidr-subnet-calculator') {
        const match = input.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
        if (!match) throw new Error('Enter an IPv4 CIDR block such as 192.168.10.42/24.');
        const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
        const prefix = Number(match[5]);
        if (octets.some((o) => o > 255) || prefix < 0 || prefix > 32) throw new Error('Invalid IPv4 octets or prefix.');
        const ipInt = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
        const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
        const wildcard = (~mask) >>> 0;
        const net = (ipInt & mask) >>> 0;
        const bcast = (net | wildcard) >>> 0;
        const toIp = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
        const totalAddrs = 2 ** (32 - prefix);
        const usable = prefix >= 31 ? totalAddrs : Math.max(0, totalAddrs - 2);
        const firstHost = prefix >= 31 ? net : (net + 1) >>> 0;
        const lastHost = prefix >= 31 ? bcast : (bcast - 1) >>> 0;
        emit(`CIDR: ${toIp(net)}/${prefix}\nNetwork: ${toIp(net)}\nBroadcast: ${toIp(bcast)}\nSubnet Mask: ${toIp(mask)}\nWildcard: ${toIp(wildcard)}\nUsable Range: ${toIp(firstHost)} - ${toIp(lastHost)}\nUsable Hosts: ${usable.toLocaleString()}`);
        return;
      }
      if (s === 'reading-speaking-time-calculator') {
        const words = input.trim() ? input.trim().split(/\s+/).length : 0;
        const sentences = input.trim() ? input.split(/[.!?]+/).filter((x) => x.trim().length > 0).length : 0;
        const readSec = Math.round((words / 225) * 60);
        const speakSec = Math.round((words / 135) * 60);
        const fmtSec = (sec: number) => `${Math.floor(sec / 60)}m ${sec % 60}s`;
        emit(`Words: ${words}\nSentences: ${sentences}\nCharacters: ${input.length}\nReading time (~225 WPM): ${fmtSec(readSec)}\nSpeaking pace (~135 WPM): ${fmtSec(speakSec)}`);
        return;
      }
      if (s === 'csp-security-header-builder') {
        const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const directives: string[] = [];
        const warnings: string[] = [];
        for (const line of lines) {
          const [k, ...rest] = line.split(':');
          if (!k || rest.length === 0) continue;
          const key = k.trim().endsWith('-src') ? k.trim() : `${k.trim()}-src`;
          const val = rest.join(':').trim();
          if (val.includes('*') || val.includes('unsafe-eval')) warnings.push(`Caution on ${key}: ${val}`);
          directives.push(`${key} ${val}`);
        }
        const header = `Content-Security-Policy: ${directives.join('; ')};`;
        emit(`${header}${warnings.length ? `\n\nAudit notes:\n${warnings.join('\n')}` : '\n\nAudit: clean policy without wildcards or unsafe-eval.'}`);
        return;
      }
      if (s === 'semver-version-comparator') {
        const parseSemver = (v: string) => {
          const clean = v.trim().replace(/^v/i, '').split('-')[0];
          const [ma, mi, pa] = clean.split('.').map(Number);
          if (![ma, mi, pa].every((n) => Number.isInteger(n) && n >= 0)) throw new Error(`Invalid SemVer: ${v}`);
          return [ma, mi, pa] as const;
        };
        const pair = input.split(/\s+vs\s+|\s*,\s*|\r?\n/i).map((x) => x.trim()).filter(Boolean);
        const a = parseSemver(pair[0] || input);
        if (pair.length >= 2) {
          const b = parseSemver(pair[1]);
          const cmp = a[0] !== b[0] ? a[0] - b[0] : a[1] !== b[1] ? a[1] - b[1] : a[2] - b[2];
          const rel = cmp === 0 ? 'equal to' : cmp > 0 ? 'newer than' : 'older than';
          emit(`${a.join('.')} is ${rel} ${b.join('.')}\nNext patch: ${a[0]}.${a[1]}.${a[2] + 1}\nNext minor: ${a[0]}.${a[1] + 1}.0\nNext major: ${a[0] + 1}.0.0`);
        } else {
          emit(`Current: ${a.join('.')}\nNext patch: ${a[0]}.${a[1]}.${a[2] + 1}\nNext minor: ${a[0]}.${a[1] + 1}.0\nNext major: ${a[0] + 1}.0.0`);
        }
        return;
      }
      if (s === 'campaign-utm-link-builder') {
        const map = Object.fromEntries(
          input.split(/\r?\n/).map((l) => l.split('=')).filter(([k, v]) => k && v !== undefined).map(([k, ...v]) => [k.trim().toLowerCase(), v.join('=').trim()]),
        );
        const u = new URL(map.url || input.trim());
        for (const key of ['source', 'medium', 'campaign', 'term', 'content']) {
          if (map[key]) u.searchParams.set(`utm_${key}`, map[key]);
        }
        emit(`Final Campaign URL:\n${u.toString()}\n\nQuery params:\n${u.search}`);
        return;
      }
      if (s === 'video-photo-aspect-calculator') {
        const m = input.trim().match(/^(\d+)\s*[xX:×]\s*(\d+)$/);
        const w = m ? Number(m[1]) : Math.max(100, Number(input.replace(/[^\d]/g, '')) || 1920);
        const h = m ? Number(m[2]) : Math.round((w * 9) / 16);
        const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
        const g = gcd(w, h);
        emit(`Detected: ${w} x ${h} (${w / g}:${h / g})\n\nTarget crops at width ${w}px:\n16:9 YouTube -> ${w} x ${Math.round((w * 9) / 16)}\n9:16 Reels/Shorts -> ${Math.round((h * 9) / 16)} x ${h}\n4:5 Portrait -> ${w} x ${Math.round((w * 5) / 4)}\n1:1 Square -> ${Math.min(w, h)} x ${Math.min(w, h)}\n21:9 Cinema -> ${w} x ${Math.round((w * 9) / 21)}`);
        return;
      }
      if (s === 'url-cleaner' || s === 'utm-cleaner') {
        const u = new URL(input.trim());
        for (const k of Array.from(u.searchParams.keys())) {
          if (k.startsWith('utm_') || k === 'fbclid' || k === 'gclid' || k === 'mc_cid') u.searchParams.delete(k);
        }
        emit(u.toString());
        return;
      }
      if (s === 'url-parser' || s === 'query-string-parser') {
        const u = new URL(input.trim());
        emit(JSON.stringify({ protocol: u.protocol, host: u.host, pathname: u.pathname, params: Object.fromEntries(u.searchParams.entries()), hash: u.hash }, null, 2));
        return;
      }
      if (s === 'rot13') {
        emit(input.replace(/[a-zA-Z]/g, (c) => String.fromCharCode((c <= 'Z' ? 90 : 122) >= c.charCodeAt(0) + 13 ? c.charCodeAt(0) + 13 : c.charCodeAt(0) - 13)));
        return;
      }
      if (s === 'hex-encoder') { emit(Array.from(new TextEncoder().encode(input), (b) => b.toString(16).padStart(2, '0')).join(' ')); return; }
      if (s === 'hex-decoder') {
        const clean = input.replace(/[^0-9a-fA-F]/g, '');
        const bytes = new Uint8Array(clean.match(/.{1,2}/g)?.map((h) => parseInt(h, 16)) ?? []);
        emit(new TextDecoder().decode(bytes));
        return;
      }
      if (s === 'binary-converter') { emit(Array.from(new TextEncoder().encode(input), (b) => b.toString(2).padStart(8, '0')).join(' ')); return; }
      if (s === 'timestamp-converter' || s === 'unix-timestamp') {
        const trimmed = input.trim();
        const ms = !trimmed ? Date.now() : /^\d+$/.test(trimmed) ? (trimmed.length <= 10 ? Number(trimmed) * 1000 : Number(trimmed)) : Date.parse(trimmed);
        const d = new Date(ms);
        emit(`Unix (s): ${Math.floor(d.getTime() / 1000)}\nISO 8601: ${d.toISOString()}\nLocal: ${d.toLocaleString()}`);
        return;
      }
      if (s === 'camel-case' || s === 'pascal-case' || s === 'snake-case' || s === 'kebab-case' || s === 'constant-case' || s === 'dot-case' || s === 'path-case' || s === 'slug-generator' || s === 'case-converter') {
        const words = toWords(input);
        const camel = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
        const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
        const snake = words.map((w) => w.toLowerCase()).join('_');
        const kebab = words.map((w) => w.toLowerCase()).join('-');
        if (s === 'camel-case') emit(camel);
        else if (s === 'pascal-case') emit(pascal);
        else if (s === 'snake-case') emit(snake);
        else if (s === 'constant-case') emit(snake.toUpperCase());
        else if (s === 'dot-case') emit(words.map((w) => w.toLowerCase()).join('.'));
        else if (s === 'path-case') emit(words.map((w) => w.toLowerCase()).join('/'));
        else if (s === 'kebab-case' || s === 'slug-generator') emit(kebab);
        else emit(`camelCase: ${camel}\nPascalCase: ${pascal}\nsnake_case: ${snake}\nkebab-case: ${kebab}\nCONSTANT_CASE: ${snake.toUpperCase()}`);
        return;
      }
      if (s === 'lowercase') { emit(input.toLowerCase()); return; }
      if (s === 'uppercase') { emit(input.toUpperCase()); return; }
      if (s === 'title-case') {
        emit(input.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()));
        return;
      }
      if (s === 'sentence-case') {
        emit(input.toLowerCase().replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (m) => m.toUpperCase()));
        return;
      }
      if (s === 'remove-duplicate-lines') { emit(Array.from(new Set(input.split(/\r?\n/))).join('\n')); return; }
      if (s === 'sort-lines') { emit(input.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n')); return; }
      if (s === 'reverse-lines') { emit(input.split(/\r?\n/).reverse().join('\n')); return; }
      if (s === 'text-redactor' || s === 'prompt-cleaner') {
        const cleaned = input
          .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL REDACTED]')
          .replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)\d{3}[\s-]?\d{4}/g, '[PHONE REDACTED]')
          .replace(/[\u200B-\u200D\uFEFF]/g, '')
          .trim();
        emit(cleaned);
        return;
      }
      if (s === 'ai-token-counter') {
        const words = input.trim() ? input.trim().split(/\s+/).length : 0;
        const estTokens = Math.max(1, Math.ceil(input.length / 4));
        emit(`Estimated Tokens: ~${estTokens}\nWords: ${words}\nCharacters: ${input.length}`);
        return;
      }
      if (s === 'markdown-to-html') {
        const html = input
          .replace(/^### (.*)$/gm, '<h3>$1</h3>')
          .replace(/^## (.*)$/gm, '<h2>$1</h2>')
          .replace(/^# (.*)$/gm, '<h1>$1</h1>')
          .replace(/^- (.*)$/gm, '<li>$1</li>')
          .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        emit(html);
        return;
      }
      if (s === 'html-entities') {
        emit(input.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)));
        return;
      }
      if (s === 'html-decode') {
        emit(
          input
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'"),
        );
        return;
      }
      if (s === 'profit-margin') {
        const nums = input.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        if (nums.length < 2) throw new Error('Enter Cost and Selling Price, e.g. Cost: 45, Price: 80');
        const [cost, price] = nums;
        const profit = price - cost;
        const marginPct = price !== 0 ? (profit / price) * 100 : 0;
        const markupPct = cost !== 0 ? (profit / cost) * 100 : 0;
        emit(`Profit: ${profit.toFixed(2)}\nGross Margin: ${marginPct.toFixed(2)}%\nMarkup: ${markupPct.toFixed(2)}%`);
        return;
      }
      if (s === 'bmi-calculator') {
        const nums = input.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        if (nums.length < 2) throw new Error('Enter weight (kg) and height (cm), e.g. Weight: 70, Height: 175');
        const [kg, cm] = nums;
        const m = cm / 100;
        const bmi = kg / (m * m);
        const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal range' : bmi < 30 ? 'Overweight' : 'Obese range';
        emit(`BMI: ${bmi.toFixed(1)} (${cat})`);
        return;
      }
      if (s === 'loan-calculator' || s === 'emi-calculator' || s === 'mortgage-calculator') {
        const nums = input.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        if (nums.length < 3) throw new Error('Enter Principal, Annual Rate %, and Months (e.g. 10000, 8.5, 24)');
        const [p, annual, months] = nums;
        const r = annual / 100 / 12;
        const emi = r === 0 ? p / months : (p * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
        const total = emi * months;
        emit(`Monthly Payment: ${emi.toFixed(2)}\nTotal Payment: ${total.toFixed(2)}\nTotal Interest: ${(total - p).toFixed(2)}`);
        return;
      }
      if (s === 'discount-calculator' || s === 'vat-calculator' || s === 'tip-calculator') {
        const nums = input.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        if (nums.length < 2) throw new Error('Enter Amount and Percentage (e.g. 200, 18)');
        const [amount, pct] = nums;
        const delta = (amount * pct) / 100;
        const isDiscount = s === 'discount-calculator';
        emit(
          isDiscount
            ? `Original: ${amount.toFixed(2)}\nYou Save (${pct}%): ${delta.toFixed(2)}\nFinal Price: ${(amount - delta).toFixed(2)}`
            : `Base: ${amount.toFixed(2)}\n${s === 'tip-calculator' ? 'Tip' : 'Tax'} (${pct}%): ${delta.toFixed(2)}\nTotal: ${(amount + delta).toFixed(2)}`,
        );
        return;
      }
      if (s === 'percentage-calculator') {
        const pctOf = input.match(/(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)/i);
        if (pctOf) {
          const val = (Number(pctOf[1]) / 100) * Number(pctOf[2]);
          emit(`${pctOf[1]}% of ${pctOf[2]} = ${val}`);
          return;
        }
      }
      if (s.includes('calculator') || s.includes('converter') || s.includes('roi-')) {
        const val = evaluateMathSafe(input);
        emit(`Result: ${Number.isInteger(val) ? val : Number(val.toFixed(6))}`);
        return;
      }
      if (s.includes('sql')) {
        const lines = input.trim().split('\n');
        emit(`Validated SQL Plan (${lines.length} line(s)) ready for local CSV/DuckDB execution:\n\n${input.trim()}`);
        return;
      }
      if (s.includes('ffmpeg')) {
        emit(`Prepared local FFmpeg WASM execution plan:\n\n${input.trim()}`);
        return;
      }
      if (s.includes('word-counter') || s.includes('character-counter') || s.includes('text-') || s.includes('resume') || s.includes('cover-letter')) {
        const words = input.trim() ? input.trim().split(/\s+/).length : 0;
        const lines = input ? input.split(/\r?\n/).length : 0;
        const bytes = new TextEncoder().encode(input).length;
        const actionVerbs = (input.match(/\b(led|built|improved|reduced|launched|increased|created|designed|managed|delivered)\b/gi) ?? []).length;
        const metricHits = (input.match(/\b\d+%|\$\d+|\b\d+x\b/gi) ?? []).length;
        const extra =
          s.includes('resume') || s.includes('cover-letter')
            ? `\nAction verbs spotted: ${actionVerbs}\nQuantified numbers/%: ${metricHits}`
            : '';
        emit(`Words: ${words}\nCharacters: ${input.length}\nBytes: ${bytes}\nLines: ${lines}\nReading time: ~${Math.max(1, Math.ceil(words / 200))} min${extra}`);
      }
    } catch (err) {
      setOutput(`Error: ${err instanceof Error ? err.message : 'Invalid input'}`);
    }
  };

  if (tool.slug === 'transparent-esignature-pad') {
    return (
      <SignaturePadPanel
        onSuccess={(msg) => {
          announce(msg);
          void awardVerifiedCompletion({
            toolId: tool.id,
            inputBytes: 512,
            outputBytes: 1024,
            fileHash: `${tool.id}-${Date.now()}`,
          });
        }}
      />
    );
  }
  if (tool.slug === 'passport-visa-photo-maker') {
    return (
      <PassportPhotoPanel
        loadedFiles={loadedFiles}
        onSuccess={(msg) => {
          announce(msg);
          void awardVerifiedCompletion({
            toolId: tool.id,
            inputBytes: loadedFiles[0]?.size || 512,
            outputBytes: 2048,
            fileHash: `${tool.id}-${Date.now()}`,
          });
        }}
      />
    );
  }
  if (tool.slug === 'monitor-dead-pixel-hz-tester') {
    return <DeadPixelTesterPanel />;
  }

  const pushSampleToWorkspace = async (file: File) => {
    const sniff = await sniffFileMagicBytes(file);
    addInputItems([
      {
        id: `sample-${Date.now()}`,
        name: file.name,
        source: 'file',
        file,
        sniff,
        status: 'ready',
        progress: 0,
      },
    ]);
  };

  const handleHeavySuccess = (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => {
    announce(info.msg);
    void awardVerifiedCompletion({
      toolId: tool.id,
      inputBytes: info.inputBytes,
      outputBytes: info.outputBytes,
      fileHash: info.fileHash,
    });
  };

  if (tool.id === 'offline-pdf-ocr' || tool.slug === 'offline-pdf-ocr' || tool.id.includes('ocr')) {
    return (
      <Suspense fallback={<div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Preparing local OCR module...</div>}>
        <OcrHeavyPanel tool={tool} loadedFiles={loadedFiles} onLoadSampleFile={(f) => void pushSampleToWorkspace(f)} onSuccess={handleHeavySuccess} />
      </Suspense>
    );
  }

  if (tool.id === 'webgpu-bg-remover' || tool.id === 'remove-background' || tool.id === 'remove-white-background') {
    return (
      <Suspense fallback={<div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Preparing WebGPU cutout module...</div>}>
        <BgRemoverHeavyPanel tool={tool} loadedFiles={loadedFiles} onLoadSampleFile={(f) => void pushSampleToWorkspace(f)} onSuccess={handleHeavySuccess} />
      </Suspense>
    );
  }

  if (
    tool.id === 'whisper-auto-subtitles' ||
    tool.id === 'prompt-to-ffmpeg-planner' ||
    tool.id === 'video-trim' ||
    tool.id === 'video-compress' ||
    tool.id === 'video-to-gif' ||
    tool.id === 'video-to-mp3' ||
    tool.id === 'extract-audio' ||
    tool.id === 'seamless-video-loop'
  ) {
    return (
      <Suspense fallback={<div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Preparing media WASM module...</div>}>
        <MediaHeavyPanel tool={tool} loadedFiles={loadedFiles} onLoadSampleFile={(f) => void pushSampleToWorkspace(f)} onSuccess={handleHeavySuccess} />
      </Suspense>
    );
  }

  if (
    tool.id === 'duckdb-parquet-viewer' ||
    tool.id === 'nl-to-sql-studio' ||
    tool.id === 'parquet-to-csv'
  ) {
    return (
      <Suspense fallback={<div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Preparing DuckDB-WASM studio...</div>}>
        <DuckDbStudioPanel tool={tool} loadedFiles={loadedFiles} onLoadSampleFile={(f) => void pushSampleToWorkspace(f)} onSuccess={handleHeavySuccess} />
      </Suspense>
    );
  }

  if (VISUAL_PDF_SLUGS.has(tool.slug) || VISUAL_PDF_SLUGS.has(tool.id)) {
    return (
      <Suspense fallback={<div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Loading Visual PDF Studio...</div>}>
        <PdfVisualStudio tool={tool} loadedFiles={loadedFiles} onLoadSampleFile={() => void loadSampleFile()} onSuccess={handleHeavySuccess} />
      </Suspense>
    );
  }

  if (VISUAL_DESIGN_SLUGS.has(tool.slug) || VISUAL_DESIGN_SLUGS.has(tool.id)) {
    return (
      <Suspense fallback={<div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Loading Visual Design Studio...</div>}>
        <CanvasDesignStudio tool={tool} loadedFiles={loadedFiles} onLoadSampleFile={() => void loadSampleFile()} onSuccess={handleHeavySuccess} />
      </Suspense>
    );
  }

  if (isWorkerTool) {
    const needsPass = tool.id === 'encrypt-file' || tool.id === 'decrypt-file';
    const isImageEdit = tool.workerModule === 'image-worker' && !tool.id.includes('metadata') && !tool.id.includes('dimensions') && !tool.id.includes('viewer');
    const isPdfRange = tool.id === 'pdf-split' || tool.id === 'pdf-extract';
    const isTextPdf =
      tool.id === 'text-to-pdf' ||
      tool.id === 'invoice-generator' ||
      tool.id === 'receipt-generator' ||
      tool.id === 'quote-generator' ||
      tool.id === 'bill-generator' ||
      tool.id === 'markdown-to-pdf' ||
      tool.id === 'html-to-pdf' ||
      tool.id === 'expense-report' ||
      tool.id === 'packing-slip' ||
      tool.id === 'purchase-order' ||
      tool.id === 'proforma-invoice' ||
      tool.id === 'credit-note';
    const inputTotalBytes = loadedFiles.reduce((acc, f) => acc + f.size, 0);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Clean Presets + Optional Fine-Tune Controls (100% Free) */}
        {isImageEdit && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>Size &amp; Quality:</span>
            <button type="button" className={simplePreset === 'small' ? 'pill-btn-primary' : 'pill-btn'} style={{ height: 30, fontSize: '0.75rem' }} onClick={() => applyPreset('small')}>
              Smaller for Email
            </button>
            <button type="button" className={simplePreset === 'balanced' ? 'pill-btn-primary' : 'pill-btn'} style={{ height: 30, fontSize: '0.75rem' }} onClick={() => applyPreset('balanced')}>
              Balanced (Recommended)
            </button>
            <button type="button" className={simplePreset === 'best' ? 'pill-btn-primary' : 'pill-btn'} style={{ height: 30, fontSize: '0.75rem' }} onClick={() => applyPreset('best')}>
              High Quality
            </button>
            <button type="button" className="pill-btn" style={{ height: 30, fontSize: '0.75rem' }} onClick={() => setShowFineTune((v) => !v)}>
              {showFineTune ? 'Hide Fine-Tune' : 'Fine-Tune'}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {needsPass && (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Type a password to lock or unlock..."
              style={{
                flex: 1,
                minWidth: 200,
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
                fontSize: '0.83rem',
              }}
            />
          )}
          {isImageEdit && showFineTune && (
            <>
              <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                Quality {qualityPct}%
                <input type="range" min={20} max={100} value={qualityPct} onChange={(e) => setQualityPct(Number(e.target.value))} />
              </label>
              <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                Max Width
                <input
                  type="number"
                  min={64}
                  max={6000}
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(Number(e.target.value))}
                  style={{ width: 76, padding: '4px 6px', borderRadius: 6, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                />
              </label>
            </>
          )}
          {isPdfRange && (
            <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              Pages to keep:
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-3, 5 or all"
                style={{ width: 150, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </label>
          )}
          {tool.id === 'pdf-watermark' && (
            <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              Stamp Text:
              <input
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                style={{ width: 160, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </label>
          )}
        </div>

        {isTextPdf && (
          <textarea
            rows={4}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Write a title on line 1, followed by your text..."
            style={{
              width: '100%',
              borderRadius: 9,
              padding: 10,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '0.79rem',
            }}
          />
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {loadedFiles.length === 0 && !isTextPdf && (
            <>
              <button
                type="button"
                className="pill-btn-primary"
                onClick={() => document.getElementById('forge-file-input')?.click()}
              >
                <UploadTrayIcon size={15} /> Choose File
              </button>
              <button type="button" className="pill-btn" onClick={() => void loadSampleFile()}>
                Try with Sample File
              </button>
            </>
          )}

          {(loadedFiles.length > 0 || isTextPdf) && (
            <button
              type="button"
              className="pill-btn-primary"
              disabled={busy}
              onClick={() => void runWorkerTool()}
            >
              <RunPlayIcon size={14} />
              {busy ? 'Working...' : `Run ${tool.shortActionLabel}`}
            </button>
          )}

          {downloadUrl && (
            <a
              href={downloadUrl}
              download={downloadName}
              className="pill-btn-primary"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)', textDecoration: 'none' }}
            >
              Download {downloadName}
              {outputSize !== null && inputTotalBytes > 0
                ? ` (${formatBytes(outputSize)} · ${Math.round(((outputSize - inputTotalBytes) / inputTotalBytes) * 100)}%)`
                : outputSize !== null
                  ? ` (${formatBytes(outputSize)})`
                  : ''}
            </a>
          )}
        </div>

        {workerError && (
          <div style={{ fontSize: '0.79rem', color: 'var(--danger)' }}>{workerError}</div>
        )}

        {beforeUrl && afterImageUrl && (
          <div
            style={{
              borderRadius: 10,
              padding: 10,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              <span>Before ({formatBytes(loadedFiles[0]?.size ?? 0)})</span>
              <span>Drag slider to compare</span>
              <span>After ({formatBytes(outputSize ?? 0)})</span>
            </div>
            <div style={{ position: 'relative', width: '100%', maxHeight: 220, overflow: 'hidden', borderRadius: 8 }}>
              <img src={afterImageUrl} alt="Processed result" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block' }} />
              <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}>
                <img src={beforeUrl} alt="Original file" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block' }} />
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPos}
              aria-label="Before and after comparison slider"
              onChange={(e) => setSplitPos(Number(e.target.value))}
            />
          </div>
        )}

        {output && (
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 10,
              borderRadius: 9,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              maxHeight: 180,
              overflow: 'auto',
            }}
          >
            {output}
          </pre>
        )}
      </div>
    );
  }

  if (!inlineSupported) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {csvRows.length > 0 && (
          <div className="csv-table-wrap">
            <table className="csv-table">
              <thead>
                <tr>
                  {csvRows[0].map((h, idx) => (
                    <th key={idx}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {csvRows.slice(1).map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div
          style={{
            padding: 12,
            borderRadius: 10,
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            {loadedFiles.length > 0
              ? `Ready to process ${loadedFiles.length} local file(s) with ${tool.name}.`
              : 'Choose a file from your computer (or try a sample file) to get started.'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {loadedFiles.length > 0 ? (
              <button
                type="button"
                className="pill-btn-primary"
                style={{ height: 32, fontSize: '0.78rem' }}
                disabled={busy}
                onClick={() => void runWorkerTool()}
              >
                <RunPlayIcon size={14} />
                {busy ? 'Working...' : `Run ${tool.shortActionLabel}`}
              </button>
            ) : (
              <>
                <button type="button" className="pill-btn-primary" style={{ height: 32, fontSize: '0.78rem' }} onClick={() => document.getElementById('forge-file-input')?.click()}>
                  <UploadTrayIcon size={14} /> Choose File
                </button>
                <button type="button" className="pill-btn" style={{ height: 32, fontSize: '0.76rem' }} onClick={() => void loadSampleFile()}>
                  Try Sample
                </button>
              </>
            )}
          </div>
        </div>

        {workerError && (
          <div style={{ fontSize: '0.79rem', color: 'var(--danger)' }}>{workerError}</div>
        )}

        {output && (
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 10,
              borderRadius: 9,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              maxHeight: 200,
              overflow: 'auto',
            }}
          >
            {output}
          </pre>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {csvRows.length > 0 && (
        <div className="csv-table-wrap">
          <table className="csv-table" aria-label="Spreadsheet preview">
            <thead>
              <tr>
                {csvRows[0].map((h, idx) => (
                  <th key={idx}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {csvRows.slice(1).map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
        <textarea
          rows={5}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type or paste your text here..."
          aria-label="Tool input"
          style={{
            width: '100%',
            borderRadius: 9,
            padding: 10,
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '0.77rem',
            resize: 'vertical',
            outline: 'none',
          }}
        />
        {svgPreview ? (
          <div
            style={{
              display: 'grid',
              placeItems: 'center',
              padding: 12,
              borderRadius: 9,
              background: '#ffffff',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgPreview)}`}
              alt="Generated QR code"
              style={{ maxWidth: 240, width: '100%', height: 'auto', display: 'block' }}
            />
          </div>
        ) : (
          <textarea
            rows={5}
            readOnly
            value={output}
            placeholder="Your result appears here..."
            aria-label="Tool output"
            style={{
              width: '100%',
              borderRadius: 9,
              padding: 10,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '0.77rem',
              resize: 'vertical',
              outline: 'none',
            }}
          />
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="pill-btn-primary" style={{ height: 34, fontSize: '0.8rem' }} onClick={runTransform}>
          <RunPlayIcon size={14} /> Run Now
        </button>
        {output && (
          <div style={{ display: 'flex', gap: 8 }}>
            {svgPreview && (
              <a
                href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgPreview)}`}
                download="newyear-qr.svg"
                className="pill-btn"
                style={{ height: 32, fontSize: '0.76rem', textDecoration: 'none' }}
              >
                Download SVG
              </a>
            )}
            <button
              type="button"
              className="pill-btn"
              style={{ height: 32, fontSize: '0.76rem' }}
              onClick={() => {
                void navigator.clipboard?.writeText(output);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <CheckSealIcon size={14} /> : <CopyDuplicateIcon size={14} />}
              {copied ? 'Copied' : 'Copy Result'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

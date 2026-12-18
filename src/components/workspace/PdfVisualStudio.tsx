import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { zipSync } from 'fflate';
import {
  exportVisualEditedPdf,
  inspectPdfFormFields,
  type PdfFormFieldSpec,
  type PdfVisualOverlay,
  type PdfVisualPageSpec,
} from '@/engines/pdf-engine';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';
import { CloseCrossIcon, PlusAddIcon, UploadTrayIcon } from '@/components/icons/AtelierIcons';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
}

type StudioTab = 'pages' | 'sign' | 'edit' | 'stamp';
type EditSubTool = 'select' | 'text' | 'highlight' | 'rect' | 'redact' | 'draw';
type SignInputMode = 'draw' | 'type' | 'stamp' | 'upload';
type LocalPdfOverlay = PdfVisualOverlay & { pageUid?: string };

interface RenderedPageSlot {
  uid: string;
  sourceDocIndex: number;
  sourcePageIndex: number;
  extraRotation: number;
  thumbUrl: string;
  aspectRatio: number; // width / height
}

interface PdfVisualStudioProps {
  tool: ToolManifest;
  loadedFiles: File[];
  onLoadSampleFile: () => void;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

function getInitialTab(slug: string): StudioTab {
  if (slug.includes('sign')) return 'sign';
  if (slug.includes('edit') || slug.includes('annotate') || slug.includes('redact') || slug.includes('date')) {
    return 'edit';
  }
  if (slug.includes('watermark') || slug.includes('number') || slug.includes('header')) return 'stamp';
  return 'pages';
}

function renderTextSignatureDataUrl(text: string, colorHex: string, cursive: boolean): string {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 170;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = colorHex;
    ctx.font = cursive
      ? 'italic 68px "Brush Script MT", "Segoe Script", Georgia, cursive'
      : '700 54px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.trim() || 'Signature', 24, 88);
  }
  return c.toDataURL('image/png');
}

function renderStampBadgeDataUrl(label: string, colorHex: string): string {
  const c = document.createElement('canvas');
  c.width = 440;
  c.height = 140;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 416, 116);
    ctx.fillStyle = colorHex;
    ctx.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), 220, 72);
  }
  return c.toDataURL('image/png');
}

export const PdfVisualStudio: React.FC<PdfVisualStudioProps> = ({
  tool,
  loadedFiles,
  onLoadSampleFile,
  onSuccess,
}) => {
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);

  const pdfFiles = useMemo(
    () =>
      loadedFiles.filter(
        (f) => f.type.includes('pdf') || f.name.toLowerCase().endsWith('.pdf'),
      ),
    [loadedFiles],
  );

  const [tab, setTab] = useState<StudioTab>(() => getInitialTab(tool.slug));
  const [editTool, setEditTool] = useState<EditSubTool>(tool.slug.includes('redact') ? 'redact' : 'text');
  const [signMode, setSignMode] = useState<SignInputMode>('draw');

  const [sourceBuffers, setSourceBuffers] = useState<ArrayBuffer[]>([]);
  const [pages, setPages] = useState<RenderedPageSlot[]>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [activeStageDataUrl, setActiveStageDataUrl] = useState('');
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Signature creator state
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigDrawingRef = useRef(false);
  const [sigInk, setSigInk] = useState<'#1D1D1F' | '#0A3D91' | '#B91C2B'>('#1D1D1F');
  const [typedSig, setTypedSig] = useState('A. Sharma');
  const [typedCursive, setTypedCursive] = useState(true);
  const [readySigPng, setReadySigPng] = useState<string>('');

  // Edit / Annotate controls
  const [textDraft, setTextDraft] = useState('Approved · Reviewed');
  const [textColor, setTextColor] = useState('#1D1D1F');
  const [textSizePt, setTextSizePt] = useState(15);

  // Stamp & Export options
  const [watermarkText, setWatermarkText] = useState(tool.slug.includes('watermark') ? 'CONFIDENTIAL' : '');
  const [addNumbers, setAddNumbers] = useState(tool.slug.includes('number'));
  const [stripMeta, setStripMeta] = useState(tool.slug.includes('compress') || tool.slug.includes('metadata'));

  // Placed overlays + drag state
  const [overlays, setOverlays] = useState<LocalPdfOverlay[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [drawStrokePts, setDrawStrokePts] = useState<{ xPct: number; yPct: number }[] | null>(null);
  const [draggingId, setDraggingId] = useState<{ id: string; offX: number; offY: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportName, setExportName] = useState('');
  const [exportBytes, setExportBytes] = useState(0);
  const [formFields, setFormFields] = useState<PdfFormFieldSpec[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [extractedPageText, setExtractedPageText] = useState('');
  const [extractingText, setExtractingText] = useState(false);
  const [stampAllPages, setStampAllPages] = useState(false);
  const [pdfSearchQuery, setPdfSearchQuery] = useState('');
  const [pdfSearchHits, setPdfSearchHits] = useState<{ pageIdx: number; snippet: string }[]>([]);
  const [searchingPdf, setSearchingPdf] = useState(false);

  useEffect(() => {
    setTab(getInitialTab(tool.slug));
    if (tool.slug.includes('redact')) setEditTool('redact');
    if (tool.slug.includes('watermark')) setWatermarkText('CONFIDENTIAL');
    if (tool.slug.includes('number')) setAddNumbers(true);
  }, [tool.slug]);

  // Render thumbnails for all loaded PDFs in memory
  useEffect(() => {
    let cancelled = false;
    if (pdfFiles.length === 0) {
      setSourceBuffers([]);
      setPages([]);
      setOverlays([]);
      setActiveStageDataUrl('');
      setExportUrl(null);
      return;
    }

    const loadAll = async () => {
      setLoadingPdf(true);
      setLoadError('');
      try {
        const bufs = await Promise.all(pdfFiles.map((f) => f.arrayBuffer()));
        const collected: RenderedPageSlot[] = [];
        const discoveredForms = bufs[0] ? await inspectPdfFormFields(bufs[0].slice(0)) : [];

        for (let docIdx = 0; docIdx < bufs.length; docIdx++) {
          const loadingTask = pdfjsLib.getDocument({ data: bufs[docIdx].slice(0) });
          try {
            const doc = await loadingTask.promise;
            for (let p = 1; p <= doc.numPages; p++) {
              if (p <= 30) {
                const page = await doc.getPage(p);
                const vp = page.getViewport({ scale: 0.45 });
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.floor(vp.width));
                canvas.height = Math.max(1, Math.floor(vp.height));
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
                }
                collected.push({
                  uid: `p-${docIdx}-${p}-${Math.random().toString(36).slice(2, 6)}`,
                  sourceDocIndex: docIdx,
                  sourcePageIndex: p - 1,
                  extraRotation: 0,
                  thumbUrl: canvas.toDataURL('image/jpeg', 0.8),
                  aspectRatio: vp.width / vp.height || 0.707,
                });
              } else {
                const svgThumb = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="190"><rect width="140" height="190" fill="#F5F5F7" stroke="#D4D4D8"/><text x="70" y="96" font-family="sans-serif" font-size="14" font-weight="700" fill="#424245" text-anchor="middle">Page ${p}</text></svg>`)}`;
                collected.push({
                  uid: `p-${docIdx}-${p}-${Math.random().toString(36).slice(2, 6)}`,
                  sourceDocIndex: docIdx,
                  sourcePageIndex: p - 1,
                  extraRotation: 0,
                  thumbUrl: svgThumb,
                  aspectRatio: 0.737,
                });
              }
            }
          } finally {
            await loadingTask.destroy().catch(() => {});
          }
        }
        if (!cancelled) {
          setSourceBuffers(bufs);
          setPages(collected);
          setActivePageIdx(0);
          setOverlays([]);
          setExportUrl(null);
          setExtractedPageText('');
          setFormFields(discoveredForms);
          const initVals: Record<string, string | boolean> = {};
          for (const ff of discoveredForms) initVals[ff.name] = ff.value;
          setFormValues(initVals);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to preview this PDF.');
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [pdfFiles]);

  // High-res stage render of active page
  const activePage = pages[activePageIdx];
  useEffect(() => {
    let cancelled = false;
    if (!activePage || sourceBuffers.length === 0) {
      setActiveStageDataUrl('');
      return;
    }
    const buf = sourceBuffers[activePage.sourceDocIndex];
    if (!buf) return;

    const renderHiRes = async () => {
      const task = pdfjsLib.getDocument({ data: buf.slice(0) });
      try {
        const doc = await task.promise;
        const page = await doc.getPage(activePage.sourcePageIndex + 1);
        const vp = page.getViewport({ scale: 1.65, rotation: activePage.extraRotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        }
        if (!cancelled) {
          setActiveStageDataUrl(canvas.toDataURL('image/png'));
        }
      } catch {
        if (!cancelled) setActiveStageDataUrl(activePage.thumbUrl);
      } finally {
        await task.destroy().catch(() => {});
      }
    };

    void renderHiRes();
    return () => {
      cancelled = true;
    };
  }, [activePage, sourceBuffers]);

  // Generate default typed signature image so users can place in 1 click immediately
  useEffect(() => {
    if (signMode === 'type') {
      setReadySigPng(renderTextSignatureDataUrl(typedSig, sigInk, typedCursive));
    }
  }, [signMode, typedSig, sigInk, typedCursive]);

  const handleSigPadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.setPointerCapture(e.pointerId);
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * c.width;
    const y = ((e.clientY - rect.top) / rect.height) * c.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = sigInk;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
    sigDrawingRef.current = true;
  };

  const handleSigPadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sigDrawingRef.current || !sigCanvasRef.current) return;
    const c = sigCanvasRef.current;
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * c.width;
    const y = ((e.clientY - rect.top) / rect.height) * c.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const handleSigPadUp = () => {
    if (!sigDrawingRef.current || !sigCanvasRef.current) return;
    sigDrawingRef.current = false;
    setReadySigPng(sigCanvasRef.current.toDataURL('image/png'));
  };

  const clearSigPad = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setReadySigPng('');
  };

  const placeSignatureOnPage = useCallback(
    (xPct = 0.56, yPct = 0.72, dataUrl?: string) => {
      const url = dataUrl || readySigPng;
      if (!url) return;
      if (stampAllPages && pages.length > 1) {
        const createdIds: string[] = [];
        const newItems: LocalPdfOverlay[] = pages.map((pg, idx) => {
          const id = `ov-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
          createdIds.push(id);
          return {
            id,
            pageIdx: idx,
            pageUid: pg.uid,
            kind: 'signature',
            xPct: Math.max(0.02, Math.min(0.68, xPct)),
            yPct: Math.max(0.02, Math.min(0.84, yPct)),
            wPct: 0.28,
            hPct: 0.1,
            pngDataUrl: url,
          };
        });
        setOverlays((prev) => [...prev, ...newItems]);
        if (createdIds[0]) setSelectedOverlayId(createdIds[0]);
        return;
      }
      const id = `ov-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setOverlays((prev) => [
        ...prev,
        {
          id,
          pageIdx: activePageIdx,
          pageUid: pages[activePageIdx]?.uid,
          kind: 'signature',
          xPct: Math.max(0.02, Math.min(0.68, xPct)),
          yPct: Math.max(0.02, Math.min(0.84, yPct)),
          wPct: 0.28,
          hPct: 0.1,
          pngDataUrl: url,
        },
      ]);
      setSelectedOverlayId(id);
    },
    [activePageIdx, readySigPng, stampAllPages, pages],
  );

  const stagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yPct = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (tab === 'sign' && readySigPng) {
      placeSignatureOnPage(Math.max(0.02, xPct - 0.12), Math.max(0.02, yPct - 0.04));
      return;
    }

    if (tab === 'edit') {
      if (editTool === 'draw') {
        stageRef.current.setPointerCapture(e.pointerId);
        setDrawStrokePts([{ xPct, yPct }]);
        return;
      }
      if (editTool === 'text' && textDraft.trim()) {
        const id = `ov-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        setOverlays((prev) => [
          ...prev,
          {
            id,
            pageIdx: activePageIdx,
            pageUid: activePage?.uid,
            kind: 'text',
            xPct: Math.max(0.03, Math.min(0.75, xPct)),
            yPct: Math.max(0.03, Math.min(0.92, yPct)),
            text: textDraft.trim(),
            fontSizePt: textSizePt,
            colorHex: textColor,
          },
        ]);
        setSelectedOverlayId(id);
        return;
      }
      if (editTool === 'highlight' || editTool === 'rect' || editTool === 'redact') {
        const id = `ov-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        setOverlays((prev) => [
          ...prev,
          {
            id,
            pageIdx: activePageIdx,
            pageUid: activePage?.uid,
            kind: editTool,
            xPct: Math.max(0.02, Math.min(0.72, xPct)),
            yPct: Math.max(0.02, Math.min(0.88, yPct)),
            wPct: editTool === 'highlight' ? 0.34 : 0.28,
            hPct: editTool === 'highlight' ? 0.045 : 0.08,
            colorHex: editTool === 'highlight' ? '#FACC15' : editTool === 'redact' ? '#000000' : textColor,
          },
        ]);
        setSelectedOverlayId(id);
      }
    }
  };

  const stagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yPct = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (drawStrokePts) {
      setDrawStrokePts((pts) => (pts ? [...pts, { xPct, yPct }] : null));
      return;
    }

    if (draggingId) {
      setOverlays((prev) =>
        prev.map((ov) => {
          if (ov.id !== draggingId.id || ov.kind === 'draw') return ov;
          return {
            ...ov,
            xPct: Math.max(0.01, Math.min(0.85, xPct - draggingId.offX)),
            yPct: Math.max(0.01, Math.min(0.92, yPct - draggingId.offY)),
          };
        }),
      );
    }
  };

  const stagePointerUp = () => {
    if (drawStrokePts && drawStrokePts.length >= 2) {
      const id = `ov-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setOverlays((prev) => [
        ...prev,
        {
          id,
          pageIdx: activePageIdx,
          pageUid: activePage?.uid,
          kind: 'draw',
          points: drawStrokePts,
          colorHex: textColor === '#1D1D1F' ? '#B91C2B' : textColor,
          strokePt: 2.5,
        },
      ]);
      setSelectedOverlayId(id);
    }
    setDrawStrokePts(null);
    setDraggingId(null);
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, extraRotation: (p.extraRotation + 90) % 360 } : p)),
    );
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
    setActivePageIdx(nextIdx);
  };

  const duplicatePage = (idx: number) => {
    const src = pages[idx];
    if (!src) return;
    const copy: RenderedPageSlot = { ...src, uid: `${src.uid}-dup-${Date.now()}` };
    setPages((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const deletePage = (idx: number) => {
    if (pages.length <= 1) return;
    setPages((prev) => prev.filter((_, i) => i !== idx));
    setActivePageIdx((cur) => Math.max(0, cur >= idx ? cur - 1 : cur));
  };

  const handleSavePdf = async () => {
    if (sourceBuffers.length === 0 || pages.length === 0) return;
    setExporting(true);
    setLoadError('');
    try {
      const specs: PdfVisualPageSpec[] = pages.map((p) => ({
        sourceDocIndex: p.sourceDocIndex,
        sourcePageIndex: p.sourcePageIndex,
        extraRotation: p.extraRotation,
      }));
      const resolvedOverlays: PdfVisualOverlay[] = overlays
        .map((ov) => {
          const idx = ov.pageUid ? pages.findIndex((p) => p.uid === ov.pageUid) : ov.pageIdx;
          return idx >= 0 && idx < pages.length ? { ...ov, pageIdx: idx } : null;
        })
        .filter((x): x is PdfVisualOverlay => x !== null);

      // True Burn-In Redaction: rasterize pages containing redact zones so underlying text is destroyed
      const redactedPagePngs: Record<number, Uint8Array> = {};
      const redactedIndices = new Set(
        resolvedOverlays.filter((o) => o.kind === 'redact').map((o) => o.pageIdx),
      );
      for (const pageIdx of redactedIndices) {
        const spec = pages[pageIdx];
        const buf = sourceBuffers[spec.sourceDocIndex];
        if (!buf) continue;
        const task = pdfjsLib.getDocument({ data: buf.slice(0) });
        try {
          const doc = await task.promise;
          const page = await doc.getPage(spec.sourcePageIndex + 1);
          const vp = page.getViewport({ scale: 2, rotation: spec.extraRotation });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
            for (const ov of resolvedOverlays) {
              if (ov.pageIdx === pageIdx && ov.kind === 'redact') {
                ctx.fillStyle = '#000000';
                ctx.fillRect(
                  ov.xPct * canvas.width,
                  ov.yPct * canvas.height,
                  ov.wPct * canvas.width,
                  ov.hPct * canvas.height,
                );
              }
            }
          }
          const pngBlob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Redaction render failed'))), 'image/png'),
          );
          redactedPagePngs[pageIdx] = new Uint8Array(await pngBlob.arrayBuffer());
        } finally {
          await task.destroy().catch(() => {});
        }
      }

      const outBytes = await exportVisualEditedPdf(sourceBuffers, specs, resolvedOverlays, {
        watermarkText: watermarkText.trim() || undefined,
        addPageNumbers: addNumbers,
        stripMetadata: stripMeta,
        formValues: Object.keys(formValues).length > 0 ? formValues : undefined,
        redactedPagePngs: Object.keys(redactedPagePngs).length > 0 ? redactedPagePngs : undefined,
      });
      const blob = new Blob([outBytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
      const base = (pdfFiles[0]?.name || 'document.pdf').replace(/\.pdf$/i, '');
      const fileName = `${base}.${tool.slug.includes('sign') ? 'signed' : tool.slug.includes('compress') ? 'compact' : 'edited'}.pdf`;
      const url = recordSessionResult({ name: fileName, mime: 'application/pdf', blob, toolId: tool.id });
      setExportUrl(url);
      setExportName(fileName);
      setExportBytes(blob.size);
      const inBytes = pdfFiles.reduce((s, f) => s + f.size, 0);
      onSuccess({
        msg: `Saved ${fileName} locally (${Math.round(blob.size / 1024)} KB).`,
        inputBytes: inBytes,
        outputBytes: blob.size,
        fileHash: `${tool.id}-${inBytes}-${blob.size}`,
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleExtractActivePageText = async () => {
    if (!activePage || sourceBuffers.length === 0) return;
    const buf = sourceBuffers[activePage.sourceDocIndex];
    if (!buf) return;
    setExtractingText(true);
    const task = pdfjsLib.getDocument({ data: buf.slice(0) });
    try {
      const doc = await task.promise;
      const page = await doc.getPage(activePage.sourcePageIndex + 1);
      const txtContent = await page.getTextContent();
      const lines = txtContent.items
        .map((it) => ('str' in it ? it.str : ''))
        .filter(Boolean)
        .join(' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      setExtractedPageText(lines || '(No selectable text found on this page — page may be scanned image.)');
    } catch (err) {
      setExtractedPageText(err instanceof Error ? err.message : 'Unable to extract page text.');
    } finally {
      await task.destroy().catch(() => {});
      setExtractingText(false);
    }
  };

  const handleSplitPagesToZip = async () => {
    if (sourceBuffers.length === 0 || pages.length === 0) return;
    setExporting(true);
    setLoadError('');
    try {
      const entries: Record<string, Uint8Array> = {};
      for (let i = 0; i < pages.length; i++) {
        const spec = pages[i];
        const singlePdf = await exportVisualEditedPdf(
          sourceBuffers,
          [{ sourceDocIndex: spec.sourceDocIndex, sourcePageIndex: spec.sourcePageIndex, extraRotation: spec.extraRotation }],
          overlays.filter((o) => o.pageIdx === i).map((o) => ({ ...o, pageIdx: 0 })),
          {
            watermarkText: watermarkText.trim() || undefined,
            stripMetadata: stripMeta,
          },
        );
        entries[`page-${String(i + 1).padStart(2, '0')}.pdf`] = singlePdf;
      }
      const zipped = zipSync(entries);
      const blob = new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
      const fileName = `${(pdfFiles[0]?.name || 'document').replace(/\.pdf$/i, '')}-split-pages.zip`;
      const url = recordSessionResult({ name: fileName, mime: 'application/zip', blob, toolId: tool.id });
      setExportUrl(url);
      setExportName(fileName);
      setExportBytes(blob.size);
      onSuccess({
        msg: `Split ${pages.length} individual PDF pages into ${fileName}.`,
        inputBytes: pdfFiles.reduce((s, f) => s + f.size, 0),
        outputBytes: blob.size,
        fileHash: `${tool.id}-splitzip-${pages.length}`,
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Split to ZIP failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleSearchAllPages = async () => {
    const q = pdfSearchQuery.trim().toLowerCase();
    if (!q || sourceBuffers.length === 0 || pages.length === 0) {
      setPdfSearchHits([]);
      return;
    }
    setSearchingPdf(true);
    setLoadError('');
    const tasks: ReturnType<typeof pdfjsLib.getDocument>[] = [];
    try {
      const openedDocs = new Map<number, Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>>();
      const hits: { pageIdx: number; snippet: string }[] = [];
      for (let i = 0; i < pages.length; i++) {
        const spec = pages[i];
        let doc = openedDocs.get(spec.sourceDocIndex);
        if (!doc) {
          const buf = sourceBuffers[spec.sourceDocIndex];
          if (!buf) continue;
          const task = pdfjsLib.getDocument({ data: buf.slice(0) });
          tasks.push(task);
          doc = await task.promise;
          openedDocs.set(spec.sourceDocIndex, doc);
        }
        const page = await doc.getPage(spec.sourcePageIndex + 1);
        const content = await page.getTextContent();
        const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
        const idx = text.toLowerCase().indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 24);
          const snippet = text.slice(start, Math.min(text.length, idx + q.length + 32)).trim();
          hits.push({ pageIdx: i, snippet });
        }
      }
      setPdfSearchHits(hits);
    } catch (err) {
      setPdfSearchHits([]);
      setLoadError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      await Promise.all(tasks.map((t) => t.destroy().catch(() => {})));
      setSearchingPdf(false);
    }
  };

  const handleExportImagesZip = async (fmt: 'png' | 'jpeg') => {
    if (sourceBuffers.length === 0 || pages.length === 0) return;
    setExporting(true);
    setLoadError('');
    const tasks: ReturnType<typeof pdfjsLib.getDocument>[] = [];
    try {
      const openedDocs = new Map<number, Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>>();
      const entries: Record<string, Uint8Array> = {};
      for (let i = 0; i < pages.length; i++) {
        const spec = pages[i];
        let doc = openedDocs.get(spec.sourceDocIndex);
        if (!doc) {
          const buf = sourceBuffers[spec.sourceDocIndex];
          const task = pdfjsLib.getDocument({ data: buf.slice(0) });
          tasks.push(task);
          doc = await task.promise;
          openedDocs.set(spec.sourceDocIndex, doc);
        }
        const page = await doc.getPage(spec.sourcePageIndex + 1);
        const vp = page.getViewport({ scale: 2, rotation: spec.extraRotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), `image/${fmt}`, 0.92),
        );
        entries[`page-${i + 1}.${fmt === 'jpeg' ? 'jpg' : 'png'}`] = new Uint8Array(await blob.arrayBuffer());
      }
      const zipped = zipSync(entries);
      const blob = new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
      const fileName = `${(pdfFiles[0]?.name || 'pdf').replace(/\.pdf$/i, '')}-pages.zip`;
      const url = recordSessionResult({ name: fileName, mime: 'application/zip', blob, toolId: tool.id });
      setExportUrl(url);
      setExportName(fileName);
      setExportBytes(blob.size);
      onSuccess({
        msg: `Exported ${pages.length} rendered page image(s).`,
        inputBytes: pdfFiles.reduce((s, f) => s + f.size, 0),
        outputBytes: blob.size,
        fileHash: `${tool.id}-zip-${pages.length}`,
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Page image export failed.');
    } finally {
      await Promise.all(tasks.map((t) => t.destroy().catch(() => {})));
      setExporting(false);
    }
  };

  if (pdfFiles.length === 0) {
    return (
      <div className="visual-empty-funnel">
        <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: 460 }}>
          Open any PDF document directly in browser RAM to visually view pages, place signatures, add text &amp; highlights, reorder pages, or export cleanly.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          <button
            type="button"
            className="pill-btn-primary"
            style={{ height: 42, padding: '0 22px', fontSize: '0.9rem' }}
            onClick={() => document.getElementById('forge-file-input')?.click()}
          >
            <UploadTrayIcon size={16} /> Select PDF File
          </button>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 42, padding: '0 18px' }}
            onClick={onLoadSampleFile}
          >
            Try with Sample PDF
          </button>
        </div>
      </div>
    );
  }

  const activePageOverlays = overlays.filter((o) =>
    o.pageUid && activePage ? o.pageUid === activePage.uid : o.pageIdx === activePageIdx,
  );
  const inputTotalBytes = pdfFiles.reduce((s, f) => s + f.size, 0);

  return (
    <div className="visual-studio-root">
      {/* Top Studio Mode Bar */}
      <div className="visual-mode-bar" role="tablist" aria-label="PDF Studio workspace mode">
        {(
          [
            ['pages', 'Pages & Merge'],
            ['sign', 'Sign PDF'],
            ['edit', 'Edit & Annotate'],
            ['stamp', 'Watermark & Export'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'pill-btn-primary' : 'pill-btn'}
            style={{ height: 32, fontSize: '0.76rem', padding: '0 12px', flexShrink: 0 }}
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
          title="Add another PDF file to merge"
        >
          <PlusAddIcon size={13} /> Add PDF
        </button>
      </div>

      {/* Contextual Tool Controls Strip */}
      {tab === 'pages' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 29, fontSize: '0.73rem' }}
              disabled={pages.length < 2}
              onClick={() => setPages((prev) => [...prev].reverse())}
            >
              Reverse Order
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 29, fontSize: '0.73rem' }}
              disabled={exporting || pages.length === 0}
              onClick={() => void handleSplitPagesToZip()}
            >
              Split Each Page (.zip)
            </button>
            {overlays.filter((o) => o.kind === 'redact').length > 0 && (
              <span className="pill-btn" style={{ height: 26, fontSize: '0.71rem', borderColor: 'var(--accent)', color: 'var(--accent)' }}>
                {overlays.filter((o) => o.kind === 'redact').length} Redacted Zones Armed
              </span>
            )}
            <div style={{ display: 'inline-flex', gap: 6, flex: 1, minWidth: 210, marginLeft: 'auto' }}>
              <input
                type="text"
                value={pdfSearchQuery}
                onChange={(e) => setPdfSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSearchAllPages();
                }}
                placeholder="Search text across pages..."
                style={{ flex: 1, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.75rem' }}
              />
              <button
                type="button"
                className="pill-btn-primary"
                style={{ height: 29, fontSize: '0.72rem' }}
                disabled={searchingPdf}
                onClick={() => void handleSearchAllPages()}
              >
                {searchingPdf ? 'Searching...' : 'Find'}
              </button>
            </div>
          </div>
          {pdfSearchHits.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {pdfSearchHits.map((h) => (
                <button
                  key={`hit-${h.pageIdx}`}
                  type="button"
                  className={activePageIdx === h.pageIdx ? 'pill-btn-primary' : 'pill-btn'}
                  style={{ height: 25, fontSize: '0.7rem', padding: '0 8px' }}
                  onClick={() => setActivePageIdx(h.pageIdx)}
                >
                  Page {h.pageIdx + 1}: "{h.snippet.slice(0, 28)}…"
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'sign' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>1. Create Signature:</span>
            {(['draw', 'type', 'stamp', 'upload'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={signMode === m ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 28, fontSize: '0.73rem', padding: '0 10px', textTransform: 'capitalize' }}
                onClick={() => setSignMode(m)}
              >
                {m}
              </button>
            ))}
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 4 }}>
              <input type="checkbox" checked={stampAllPages} onChange={(e) => setStampAllPages(e.target.checked)} />
              Apply to All Pages ({pages.length})
            </label>
            <div style={{ display: 'inline-flex', gap: 4, marginLeft: 'auto' }}>
              {(
                [
                  ['Black', '#1D1D1F'],
                  ['Blue', '#0A3D91'],
                  ['Crimson', '#B91C2B'],
                ] as const
              ).map(([name, hex]) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`${name} ink`}
                  onClick={() => setSigInk(hex)}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    background: hex,
                    border: sigInk === hex ? '2px solid var(--accent)' : '1px solid var(--border-strong)',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>

          {signMode === 'draw' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <canvas
                ref={sigCanvasRef}
                width={380}
                height={110}
                onPointerDown={handleSigPadDown}
                onPointerMove={handleSigPadMove}
                onPointerUp={handleSigPadUp}
                onPointerCancel={handleSigPadUp}
                style={{
                  width: '100%',
                  maxWidth: 320,
                  height: 92,
                  borderRadius: 10,
                  background: '#ffffff',
                  border: '1px dashed var(--border-strong)',
                  touchAction: 'none',
                  cursor: 'crosshair',
                }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" className="pill-btn" style={{ height: 30, fontSize: '0.74rem' }} onClick={clearSigPad}>
                  Clear Pad
                </button>
                <button
                  type="button"
                  className="pill-btn-primary"
                  style={{ height: 30, fontSize: '0.74rem' }}
                  disabled={!readySigPng}
                  onClick={() => placeSignatureOnPage()}
                >
                  Place on Page
                </button>
              </div>
            </div>
          )}

          {signMode === 'type' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                value={typedSig}
                onChange={(e) => setTypedSig(e.target.value)}
                placeholder="Type your name..."
                style={{
                  flex: 1,
                  minWidth: 160,
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              />
              <button
                type="button"
                className="pill-btn"
                style={{ height: 30, fontSize: '0.73rem' }}
                onClick={() => setTypedCursive((v) => !v)}
              >
                {typedCursive ? 'Style: Script' : 'Style: Bold'}
              </button>
              <button
                type="button"
                className="pill-btn-primary"
                style={{ height: 30, fontSize: '0.74rem' }}
                onClick={() => placeSignatureOnPage()}
              >
                Place on Page
              </button>
            </div>
          )}

          {signMode === 'stamp' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['APPROVED', 'CONFIDENTIAL', new Date().toLocaleDateString()].map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  className="pill-btn"
                  style={{ height: 30, fontSize: '0.73rem' }}
                  onClick={() => {
                    const url = renderStampBadgeDataUrl(lbl, sigInk);
                    setReadySigPng(url);
                    placeSignatureOnPage(0.55, 0.2, url);
                  }}
                >
                  Stamp: {lbl}
                </button>
              ))}
            </div>
          )}

          {signMode === 'upload' && (
            <label className="pill-btn" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
              <UploadTrayIcon size={14} /> Upload Signature PNG/JPG
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      setReadySigPng(reader.result);
                      placeSignatureOnPage(0.55, 0.72, reader.result);
                    }
                  };
                  reader.readAsDataURL(f);
                }}
              />
            </label>
          )}

          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            2. Click anywhere on the PDF preview below to drop your signature, or drag placed items to reposition.
          </div>
        </div>
      )}

      {tab === 'edit' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {(
              [
                ['text', 'Add Text'],
                ['highlight', 'Highlight'],
                ['rect', 'Rectangle'],
                ['redact', 'Blackout Redact'],
                ['draw', 'Freehand Pen'],
                ['select', 'Move Items'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={editTool === id ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 29, fontSize: '0.73rem', padding: '0 10px' }}
                onClick={() => setEditTool(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {editTool === 'text' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder="Text to place on page..."
                style={{
                  flex: 1,
                  minWidth: 160,
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              />
              <label style={{ fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                Size
                <input
                  type="number"
                  min={8}
                  max={48}
                  value={textSizePt}
                  onChange={(e) => setTextSizePt(Number(e.target.value) || 14)}
                  style={{ width: 54, padding: '4px 6px', borderRadius: 6, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </label>
              <input
                type="color"
                value={textColor}
                aria-label="Annotation color"
                onChange={(e) => setTextColor(e.target.value)}
                style={{ width: 32, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Click or draw directly on the PDF page below. Drag any placed item to reposition.
            </span>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 26, fontSize: '0.71rem', marginLeft: 'auto' }}
              disabled={extractingText}
              onClick={() => void handleExtractActivePageText()}
            >
              {extractingText ? 'Reading...' : `Extract Text (Page ${activePageIdx + 1})`}
            </button>
          </div>
          {extractedPageText && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <textarea
                rows={4}
                readOnly
                value={extractedPageText}
                style={{ width: '100%', padding: 8, borderRadius: 8, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.76rem' }}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 25, fontSize: '0.7rem' }}
                  onClick={() => void navigator.clipboard?.writeText(extractedPageText).catch(() => {})}
                >
                  Copy Extracted Text
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 25, fontSize: '0.7rem' }}
                  onClick={() => setExtractedPageText('')}
                >
                  Close
                </button>
              </div>
            </div>
          )}
          {formFields.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                Detected AcroForm Fields ({formFields.length}) — Filled &amp; Flattened on Save PDF
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                {formFields.map((ff) => (
                  <label key={ff.name} style={{ fontSize: '0.72rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span>{ff.name}</span>
                    {ff.kind === 'checkbox' ? (
                      <input
                        type="checkbox"
                        checked={Boolean(formValues[ff.name])}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, [ff.name]: e.target.checked }))}
                      />
                    ) : ff.kind === 'dropdown' && ff.options ? (
                      <select
                        value={String(formValues[ff.name] ?? '')}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, [ff.name]: e.target.value }))}
                        style={{ padding: '4px 6px', borderRadius: 6, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}
                      >
                        <option value="">Select...</option>
                        {ff.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={String(formValues[ff.name] ?? '')}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, [ff.name]: e.target.value }))}
                        style={{ padding: '4px 7px', borderRadius: 6, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
                      />
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'stamp' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Watermark:
              <input
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="e.g. CONFIDENTIAL"
                style={{ width: 150, padding: '5px 8px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </label>
            <label style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input type="checkbox" checked={addNumbers} onChange={(e) => setAddNumbers(e.target.checked)} />
              Add Page Numbers (1 / N)
            </label>
            <label style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input type="checkbox" checked={stripMeta} onChange={(e) => setStripMeta(e.target.checked)} />
              Strip Private Metadata
            </label>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="pill-btn" style={{ height: 29, fontSize: '0.73rem' }} disabled={exporting} onClick={() => void handleExportImagesZip('png')}>
              Export Pages as PNG (.zip)
            </button>
            <button type="button" className="pill-btn" style={{ height: 29, fontSize: '0.73rem' }} disabled={exporting} onClick={() => void handleExportImagesZip('jpeg')}>
              Export Pages as JPG (.zip)
            </button>
          </div>
        </div>
      )}

      {/* Main Split Visual Editor: Thumbnails + Interactive Page Stage */}
      <div className="pdf-workspace-grid">
        {/* Left / Top Page Thumbnails Rail */}
        <div className="pdf-thumbs-rail" aria-label="PDF pages">
          {loadingPdf && <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', padding: 6 }}>Rendering pages...</div>}
          {pages.map((p, idx) => (
            <div
              key={p.uid}
              className={`pdf-thumb-card ${idx === activePageIdx ? 'is-active' : ''}`}
              onClick={() => setActivePageIdx(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setActivePageIdx(idx);
              }}
            >
              <img
                src={p.thumbUrl}
                alt={`Page ${idx + 1}`}
                style={{ transform: `rotate(${p.extraRotation}deg)` }}
              />
              <div className="pdf-thumb-meta">
                <span>Page {idx + 1}</span>
                <div style={{ display: 'inline-flex', gap: 3 }}>
                  <button
                    type="button"
                    aria-label={`Rotate page ${idx + 1}`}
                    title="Rotate 90°"
                    onClick={(e) => {
                      e.stopPropagation();
                      rotatePage(idx);
                    }}
                  >
                    ↻
                  </button>
                  {idx > 0 && (
                    <button
                      type="button"
                      aria-label={`Move page ${idx + 1} earlier`}
                      title="Move up"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePage(idx, -1);
                      }}
                    >
                      ↑
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Duplicate page ${idx + 1}`}
                    title="Duplicate"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicatePage(idx);
                    }}
                  >
                    +
                  </button>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete page ${idx + 1}`}
                      title="Delete page"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePage(idx);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Center Interactive PDF Page Canvas */}
        <div className="pdf-stage-wrap">
          <div
            ref={stageRef}
            className="pdf-stage-canvas"
            onPointerDown={stagePointerDown}
            onPointerMove={stagePointerMove}
            onPointerUp={stagePointerUp}
            onPointerCancel={stagePointerUp}
            style={{ cursor: tab === 'sign' && readySigPng ? 'crosshair' : tab === 'edit' ? 'crosshair' : 'default' }}
          >
            {activeStageDataUrl ? (
              <img src={activeStageDataUrl} alt={`PDF page ${activePageIdx + 1}`} draggable={false} />
            ) : (
              <div style={{ padding: 40, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Loading PDF preview...</div>
            )}

            {/* Live Overlay Elements */}
            {activePageOverlays.map((ov) => {
              if (ov.kind === 'draw') {
                const pathD = ov.points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.xPct * 100} ${pt.yPct * 100}`).join(' ');
                return (
                  <svg
                    key={ov.id}
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                  >
                    <path d={pathD} fill="none" stroke={ov.colorHex} strokeWidth={0.7} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                );
              }
              const isSelected = selectedOverlayId === ov.id;
              return (
                <div
                  key={ov.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedOverlayId(ov.id);
                    if (!stageRef.current) return;
                    const rect = stageRef.current.getBoundingClientRect();
                    const px = (e.clientX - rect.left) / rect.width;
                    const py = (e.clientY - rect.top) / rect.height;
                    setDraggingId({ id: ov.id, offX: px - ov.xPct, offY: py - ov.yPct });
                  }}
                  style={{
                    position: 'absolute',
                    left: `${ov.xPct * 100}%`,
                    top: `${ov.yPct * 100}%`,
                    width: 'wPct' in ov ? `${ov.wPct * 100}%` : 'auto',
                    height: 'hPct' in ov ? `${ov.hPct * 100}%` : 'auto',
                    border: isSelected ? '1.5px dashed var(--accent)' : '1px dashed transparent',
                    background:
                      ov.kind === 'highlight'
                        ? 'rgba(250, 204, 21, 0.36)'
                        : ov.kind === 'redact'
                          ? '#000000'
                          : 'transparent',
                    outline: ov.kind === 'rect' ? `2px solid ${ov.colorHex}` : undefined,
                    color: ov.kind === 'text' ? ov.colorHex : undefined,
                    fontWeight: 700,
                    fontSize: ov.kind === 'text' ? `${Math.max(10, Math.round(ov.fontSizePt * 0.9))}px` : undefined,
                    cursor: 'move',
                    touchAction: 'none',
                    userSelect: 'none',
                  }}
                >
                  {(ov.kind === 'signature' || ov.kind === 'image') && (
                    <img src={ov.pngDataUrl} alt="Placed signature" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                  )}
                  {ov.kind === 'text' && <span>{ov.text}</span>}
                  {isSelected && (
                    <button
                      type="button"
                      aria-label="Remove placed item"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOverlays((prev) => prev.filter((item) => item.id !== ov.id));
                      }}
                      style={{
                        position: 'absolute',
                        top: -10,
                        right: -10,
                        width: 20,
                        height: 20,
                        borderRadius: 999,
                        border: 'none',
                        background: 'var(--crimson-text, #B91C2B)',
                        color: '#ffffff',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <CloseCrossIcon size={11} />
                    </button>
                  )}
                </div>
              );
            })}

            {drawStrokePts && drawStrokePts.length > 1 && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                <path
                  d={drawStrokePts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.xPct * 100} ${pt.yPct * 100}`).join(' ')}
                  fill="none"
                  stroke="#B91C2B"
                  strokeWidth={0.7}
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action & Download Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          {pages.length} page{pages.length === 1 ? '' : 's'} · {overlays.length} placed item{overlays.length === 1 ? '' : 's'} · Strictly 0 Bytes Uploaded
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="pill-btn-primary"
            disabled={exporting || pages.length === 0}
            onClick={() => void handleSavePdf()}
          >
            {exporting ? 'Saving PDF...' : `Save & Apply (${tool.shortActionLabel})`}
          </button>

          {exportUrl && (
            <a
              href={exportUrl}
              download={exportName}
              className="pill-btn"
              style={{ borderColor: 'var(--success-border)', color: 'var(--success)', textDecoration: 'none' }}
            >
              Download {exportName} ({Math.round(exportBytes / 1024)} KB
              {inputTotalBytes > 0
                ? ` · ${Math.round(((exportBytes - inputTotalBytes) / inputTotalBytes) * 100)}%`
                : ''}
              )
            </a>
          )}
        </div>
      </div>

      {loadError && <div style={{ fontSize: '0.78rem', color: 'var(--danger)' }}>{loadError}</div>}
    </div>
  );
};

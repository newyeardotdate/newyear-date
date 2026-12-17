import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { imagesToPdf } from '@/engines/pdf-engine';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';
import { UploadTrayIcon } from '@/components/icons/AtelierIcons';

type DesignTab = 'canvas' | 'adjust' | 'text' | 'colors';
type FrameStyle = 'none' | 'macos' | 'phone' | 'shadow';
type FontStyleKind = 'sans' | 'cursive' | 'mono';

interface TextLayer {
  id: string;
  text: string;
  xPct: number;
  yPct: number;
  sizePx: number;
  color: string;
  font: FontStyleKind;
}

interface RedactBox {
  id: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

interface CanvasDesignStudioProps {
  tool: ToolManifest;
  loadedFiles: File[];
  onLoadSampleFile: () => void;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

const SIZE_PRESETS = [
  { id: 'orig', label: 'Original Photo', w: 1200, h: 800 },
  { id: 'ig-sq', label: 'Instagram 1:1', w: 1080, h: 1080 },
  { id: 'ig-45', label: 'Portrait 4:5', w: 1080, h: 1350 },
  { id: 'story', label: 'Story 9:16', w: 1080, h: 1920 },
  { id: 'yt', label: 'YouTube 16:9', w: 1280, h: 720 },
  { id: 'og', label: 'OG Social', w: 1200, h: 630 },
] as const;

const BG_SWATCHES = [
  { id: 'frost', label: 'Frost', css: ['#F5F5F7', '#E5E7EB'] },
  { id: 'obsidian', label: 'Slate', css: ['#141416', '#2C2C32'] },
  { id: 'crimson', label: 'Crimson', css: ['#9B1220', '#F25F6C'] },
  { id: 'sunset', label: 'Amber', css: ['#EA580C', '#FACC15'] },
  { id: 'ocean', label: 'Ocean', css: ['#0F766E', '#38BDF8'] },
  { id: 'clear', label: 'Clear', css: ['transparent', 'transparent'] },
] as const;

function defaultPresetForSlug(slug: string): string {
  if (slug.includes('story')) return 'story';
  if (slug.includes('youtube') || slug.includes('thumbnail') || slug.includes('banner')) return 'yt';
  if (slug.includes('og-image') || slug.includes('x-post') || slug.includes('linkedin')) return 'og';
  if (slug.includes('instagram') || slug.includes('profile') || slug.includes('favicon') || slug.includes('icon')) return 'ig-sq';
  return 'orig';
}

function defaultTabForSlug(slug: string): DesignTab {
  if (slug.includes('color') || slug.includes('palette')) return 'colors';
  if (slug.includes('meme') || slug.includes('text') || slug.includes('caption') || slug.includes('watermark')) return 'text';
  if (slug.includes('filter') || slug.includes('blur') || slug.includes('redact') || slug.includes('grayscale') || slug.includes('sepia') || slug.includes('invert') || slug.includes('sharpen')) {
    return 'adjust';
  }
  return 'canvas';
}

export const CanvasDesignStudio: React.FC<CanvasDesignStudioProps> = ({
  tool,
  loadedFiles,
  onLoadSampleFile,
  onSuccess,
}) => {
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);

  const imageFile = useMemo(
    () =>
      loadedFiles.find(
        (f) =>
          f.type.startsWith('image/') ||
          /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(f.name),
      ) ?? null,
    [loadedFiles],
  );

  const [tab, setTab] = useState<DesignTab>(() => defaultTabForSlug(tool.slug));
  const [presetId, setPresetId] = useState<string>(() => defaultPresetForSlug(tool.slug));
  const [bgId, setBgId] = useState<string>(tool.slug.includes('macos') || tool.slug.includes('code') || tool.slug.includes('poster') ? 'obsidian' : 'frost');
  const [frame, setFrame] = useState<FrameStyle>(
    tool.slug.includes('macos') || tool.slug.includes('browser')
      ? 'macos'
      : tool.slug.includes('phone')
        ? 'phone'
        : tool.slug.includes('screenshot')
          ? 'shadow'
          : 'none',
  );
  const [paddingPct, setPaddingPct] = useState(
    tool.slug.includes('screenshot') || tool.slug.includes('mockup') || tool.slug.includes('frame') ? 10 : 0,
  );
  const [radiusPct, setRadiusPct] = useState(
    tool.slug.includes('circle') || tool.slug.includes('profile') ? 50 : tool.slug.includes('rounded') ? 14 : 0,
  );

  // Adjustments
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [blurPx, setBlurPx] = useState(0);
  const [sepiaPct, setSepiaPct] = useState(tool.slug.includes('sepia') ? 90 : 0);
  const [grayscalePct, setGrayscalePct] = useState(tool.slug.includes('grayscale') ? 100 : 0);
  const [invertPct, setInvertPct] = useState(tool.slug.includes('invert') ? 100 : 0);
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);

  // Layers
  const [textLayers, setTextLayers] = useState<TextLayer[]>(() =>
    tool.slug.includes('meme') || tool.slug.includes('caption') || tool.slug.includes('text') || tool.slug.includes('poster') || tool.slug.includes('og-image')
      ? [
          {
            id: 'txt-initial',
            text: tool.slug.includes('meme') ? 'TOP MEME TEXT' : 'Designed in Browser · 0 Bytes Uploaded',
            xPct: 0.5,
            yPct: tool.slug.includes('meme') ? 0.14 : 0.82,
            sizePx: 44,
            color: '#FFFFFF',
            font: 'sans',
          },
        ]
      : [],
  );
  const [draftText, setDraftText] = useState('New Headline');
  const [draftFont, setDraftFont] = useState<FontStyleKind>('sans');
  const [draftColor, setDraftColor] = useState('#FFFFFF');
  const [redactions, setRedactions] = useState<RedactBox[]>([]);
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);

  const [loadedBitmap, setLoadedBitmap] = useState<HTMLImageElement | null>(null);
  const [paletteHexes, setPaletteHexes] = useState<string[]>([]);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportName, setExportName] = useState('');
  const [exportSize, setExportSize] = useState(0);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setTab(defaultTabForSlug(tool.slug));
    setPresetId(defaultPresetForSlug(tool.slug));
  }, [tool.slug]);

  useEffect(() => {
    if (!imageFile) {
      setLoadedBitmap(null);
      setPaletteHexes([]);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    const img = new Image();
    img.onload = () => {
      setLoadedBitmap(img);
      // Sample dominant 5-color palette from canvas thumbnail
      const sampleC = document.createElement('canvas');
      sampleC.width = 24;
      sampleC.height = 24;
      const sCtx = sampleC.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(img, 0, 0, 24, 24);
        const data = sCtx.getImageData(0, 0, 24, 24).data;
        const picked: string[] = [];
        for (let i = 0; i < data.length; i += Math.floor(data.length / 20) * 4 || 4) {
          const hex = `#${[data[i], data[i + 1], data[i + 2]]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()}`;
          if (!picked.includes(hex) && picked.length < 6) picked.push(hex);
        }
        setPaletteHexes(picked);
      }
    };
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [imageFile]);

  const targetDimensions = useMemo(() => {
    const preset = SIZE_PRESETS.find((p) => p.id === presetId) ?? SIZE_PRESETS[0];
    if (preset.id === 'orig' && loadedBitmap) {
      const swapped = rotateDeg === 90 || rotateDeg === 270;
      return {
        w: Math.max(200, swapped ? loadedBitmap.naturalHeight : loadedBitmap.naturalWidth),
        h: Math.max(200, swapped ? loadedBitmap.naturalWidth : loadedBitmap.naturalHeight),
      };
    }
    return { w: preset.w, h: preset.h };
  }, [presetId, loadedBitmap, rotateDeg]);

  const redrawArtboard = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const { w, h } = targetDimensions;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    // 1. Background fill
    const bg = BG_SWATCHES.find((s) => s.id === bgId) ?? BG_SWATCHES[0];
    if (bg.css[0] !== 'transparent') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, bg.css[0]);
      grad.addColorStop(1, bg.css[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Foreground photo or starter template card
    const padX = Math.round((w * paddingPct) / 100);
    const padY = Math.round((h * paddingPct) / 100);
    const innerW = Math.max(40, w - padX * 2);
    const innerH = Math.max(40, h - padY * 2);
    const cornerR = Math.round((Math.min(innerW, innerH) * radiusPct) / 100);

    ctx.save();
    if (frame === 'shadow' || frame === 'macos' || frame === 'phone') {
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = Math.round(w * 0.04);
      ctx.shadowOffsetY = Math.round(h * 0.02);
    }

    const headerOffset = frame === 'macos' ? Math.max(28, Math.round(h * 0.05)) : 0;

    // Rounded clip
    ctx.beginPath();
    ctx.roundRect(padX, padY, innerW, innerH, cornerR);
    ctx.clip();

    if (frame === 'macos') {
      ctx.fillStyle = '#242428';
      ctx.fillRect(padX, padY, innerW, headerOffset);
      const dotR = Math.max(4, Math.round(headerOffset * 0.17));
      const dotY = padY + headerOffset / 2;
      ['#FF5F56', '#FFBD2E', '#27C93F'].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(padX + dotR * 3 + i * dotR * 3.2, dotY, dotR, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    if (loadedBitmap) {
      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) blur(${blurPx}px) sepia(${sepiaPct}%) grayscale(${grayscalePct}%) invert(${invertPct}%)`;
      const cx = padX + innerW / 2;
      const cy = padY + headerOffset + (innerH - headerOffset) / 2;
      ctx.translate(cx, cy);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, 1);

      const contentH = innerH - headerOffset;
      const imgAspect = loadedBitmap.naturalWidth / loadedBitmap.naturalHeight;
      const boxAspect = innerW / contentH;
      let drawW = innerW;
      let drawH = contentH;
      if (imgAspect > boxAspect) {
        drawW = contentH * imgAspect;
      } else {
        drawH = innerW / imgAspect;
      }
      ctx.drawImage(loadedBitmap, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      // Clean Canva-like starter graphic card when designing from scratch
      ctx.fillStyle = bg.id === 'obsidian' ? 'rgba(255,255,255,0.06)' : 'rgba(29,29,31,0.05)';
      ctx.fillRect(padX, padY + headerOffset, innerW, innerH - headerOffset);
    }

    ctx.restore();

    if (frame === 'phone') {
      ctx.strokeStyle = '#1D1D1F';
      ctx.lineWidth = Math.max(8, Math.round(w * 0.018));
      ctx.beginPath();
      ctx.roundRect(padX, padY, innerW, innerH, Math.max(24, cornerR));
      ctx.stroke();
    }

    // 3. Redaction / Pixelate Blocks
    for (const box of redactions) {
      ctx.fillStyle = '#111113';
      ctx.fillRect(box.xPct * w, box.yPct * h, box.wPct * w, box.hPct * h);
    }

    // 4. Draggable Text Overlays
    for (const layer of textLayers) {
      ctx.save();
      const scaledFont = Math.round((layer.sizePx / 1080) * w);
      ctx.font =
        layer.font === 'cursive'
          ? `400 ${scaledFont}px "Playwrite IT Moderna", Georgia, cursive`
          : layer.font === 'mono'
            ? `600 ${scaledFont}px "JetBrains Mono", monospace`
            : `800 ${scaledFont}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(4, Math.round(scaledFont * 0.16));
      ctx.fillStyle = layer.color;
      ctx.fillText(layer.text, layer.xPct * w, layer.yPct * h);
      ctx.restore();
    }
  }, [
    targetDimensions,
    bgId,
    paddingPct,
    radiusPct,
    frame,
    loadedBitmap,
    brightness,
    contrast,
    saturation,
    blurPx,
    sepiaPct,
    grayscalePct,
    invertPct,
    rotateDeg,
    flipH,
    redactions,
    textLayers,
  ]);

  useEffect(() => {
    redrawArtboard();
  }, [redrawArtboard]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || textLayers.length === 0) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    // Pick nearest text layer within hit radius
    let bestId: string | null = null;
    let bestDist = 0.25;
    for (const l of textLayers) {
      const d = Math.hypot(l.xPct - xPct, l.yPct - yPct);
      if (d < bestDist) {
        bestDist = d;
        bestId = l.id;
      }
    }
    if (bestId) {
      canvasRef.current.setPointerCapture(e.pointerId);
      setDragLayerId(bestId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragLayerId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const yPct = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    setTextLayers((prev) => prev.map((l) => (l.id === dragLayerId ? { ...l, xPct, yPct } : l)));
  };

  const handleExport = async (fmt: 'png' | 'jpeg' | 'webp' | 'pdf') => {
    if (!canvasRef.current) return;
    setBusy(true);
    try {
      const mime = fmt === 'png' || fmt === 'pdf' ? 'image/png' : `image/${fmt}`;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvasRef.current!.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), mime, 0.92),
      );

      let finalBlob = blob;
      let finalMime = mime;
      let ext: string = fmt === 'jpeg' ? 'jpg' : fmt;

      if (fmt === 'pdf') {
        const pdfBytes = await imagesToPdf([{ buffer: await blob.arrayBuffer(), mime: 'image/png' }]);
        finalBlob = new Blob([pdfBytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
        finalMime = 'application/pdf';
        ext = 'pdf';
      }

      const base = (imageFile?.name || tool.slug).replace(/\.[^.]+$/, '');
      const name = `${base}-design.${ext}`;
      const url = recordSessionResult({ name, mime: finalMime, blob: finalBlob, toolId: tool.id });
      setExportUrl(url);
      setExportName(name);
      setExportSize(finalBlob.size);
      onSuccess({
        msg: `Exported ${name} locally (${Math.round(finalBlob.size / 1024)} KB).`,
        inputBytes: imageFile?.size || 2048,
        outputBytes: finalBlob.size,
        fileHash: `${tool.id}-${finalBlob.size}`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="visual-studio-root">
      {/* Canva-style Mode Strip */}
      <div className="visual-mode-bar" role="tablist" aria-label="Design studio tools">
        {(
          [
            ['canvas', 'Canvas & Frames'],
            ['adjust', 'Adjust & Filters'],
            ['text', 'Text & Overlays'],
            ['colors', 'Colors'],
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

        <div style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 32, fontSize: '0.74rem', padding: '0 10px' }}
            onClick={() => document.getElementById('forge-file-input')?.click()}
          >
            <UploadTrayIcon size={13} /> {imageFile ? 'Replace Photo' : 'Upload Photo'}
          </button>
          {!imageFile && (
            <button
              type="button"
              className="pill-btn"
              style={{ height: 32, fontSize: '0.74rem', padding: '0 10px' }}
              onClick={onLoadSampleFile}
            >
              Sample Photo
            </button>
          )}
        </div>
      </div>

      {/* Contextual Control Bar */}
      {tab === 'canvas' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700 }}>Size:</span>
            {SIZE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={presetId === p.id ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 27, fontSize: '0.72rem', padding: '0 9px' }}
                onClick={() => setPresetId(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700 }}>Background:</span>
            {BG_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                aria-label={sw.label}
                title={sw.label}
                onClick={() => setBgId(sw.id)}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  background:
                    sw.css[0] === 'transparent'
                      ? 'repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 10px 10px'
                      : `linear-gradient(135deg, ${sw.css[0]}, ${sw.css[1]})`,
                  border: bgId === sw.id ? '2px solid var(--accent)' : '1px solid var(--border-strong)',
                  cursor: 'pointer',
                }}
              />
            ))}

            <span style={{ fontSize: '0.74rem', fontWeight: 700, marginLeft: 6 }}>Frame:</span>
            {(['none', 'shadow', 'macos', 'phone'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className={frame === f ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 27, fontSize: '0.71rem', padding: '0 9px', textTransform: 'capitalize' }}
                onClick={() => {
                  setFrame(f);
                  if (f !== 'none' && paddingPct === 0) setPaddingPct(10);
                }}
              >
                {f === 'macos' ? 'Browser / Mac' : f}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Padding {paddingPct}%
              <input type="range" min={0} max={24} value={paddingPct} onChange={(e) => setPaddingPct(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Corners {radiusPct}%
              <input type="range" min={0} max={50} value={radiusPct} onChange={(e) => setRadiusPct(Number(e.target.value))} />
            </label>
          </div>
        </div>
      )}

      {tab === 'adjust' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="pill-btn-primary"
              style={{ height: 28, fontSize: '0.73rem' }}
              onClick={() => {
                setBrightness(106);
                setContrast(112);
                setSaturation(114);
              }}
            >
              Auto-Adjust
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 28, fontSize: '0.73rem' }}
              onClick={() => setRotateDeg((d) => ((d + 90) % 360) as 0 | 90 | 180 | 270)}
            >
              Rotate 90°
            </button>
            <button
              type="button"
              className={flipH ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 28, fontSize: '0.73rem' }}
              onClick={() => setFlipH((v) => !v)}
            >
              Flip H
            </button>
            <button
              type="button"
              className={grayscalePct > 0 ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 28, fontSize: '0.73rem' }}
              onClick={() => setGrayscalePct((v) => (v > 0 ? 0 : 100))}
            >
              B&amp;W
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 28, fontSize: '0.73rem' }}
              onClick={() =>
                setRedactions((prev) => [
                  ...prev,
                  { id: `rd-${Date.now()}`, xPct: 0.25, yPct: 0.42, wPct: 0.5, hPct: 0.14 },
                ])
              }
            >
              + Blur/Redact Box
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 28, fontSize: '0.73rem' }}
              onClick={() => {
                setBrightness(100);
                setContrast(100);
                setSaturation(100);
                setBlurPx(0);
                setSepiaPct(0);
                setGrayscalePct(0);
                setInvertPct(0);
                setRedactions([]);
              }}
            >
              Reset
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Brightness ({brightness}%)
              <input type="range" min={40} max={180} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Contrast ({contrast}%)
              <input type="range" min={40} max={200} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Vibrance ({saturation}%)
              <input type="range" min={0} max={200} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Blur ({blurPx}px)
              <input type="range" min={0} max={16} value={blurPx} onChange={(e) => setBlurPx(Number(e.target.value))} />
            </label>
          </div>
        </div>
      )}

      {tab === 'text' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Write headline or caption..."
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
            {(['sans', 'cursive', 'mono'] as const).map((fk) => (
              <button
                key={fk}
                type="button"
                className={draftFont === fk ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 28, fontSize: '0.72rem', padding: '0 9px', textTransform: 'capitalize' }}
                onClick={() => setDraftFont(fk)}
              >
                {fk}
              </button>
            ))}
            <input
              type="color"
              value={draftColor}
              aria-label="Text color"
              onChange={(e) => setDraftColor(e.target.value)}
              style={{ width: 32, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
            <button
              type="button"
              className="pill-btn-primary"
              style={{ height: 30, fontSize: '0.74rem' }}
              onClick={() => {
                if (!draftText.trim()) return;
                setTextLayers((prev) => [
                  ...prev,
                  {
                    id: `txt-${Date.now()}`,
                    text: draftText.trim(),
                    xPct: 0.5,
                    yPct: 0.5,
                    sizePx: 48,
                    color: draftColor,
                    font: draftFont,
                  },
                ]);
              }}
            >
              + Add to Canvas
            </button>
          </div>
          {textLayers.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Drag text directly on canvas · Layers:
              </span>
              {textLayers.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="pill-btn"
                  style={{ height: 24, fontSize: '0.7rem', padding: '0 8px' }}
                  onClick={() => setTextLayers((prev) => prev.filter((item) => item.id !== l.id))}
                  title="Click to remove text layer"
                >
                  {l.text.slice(0, 18)} ×
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'colors' && (
        <div className="visual-subtool-panel">
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            {paletteHexes.length > 0
              ? 'Detected palette from uploaded image (click any swatch to apply to text):'
              : 'Upload a photo to extract its dominant HEX color palette locally.'}
          </div>
          {paletteHexes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {paletteHexes.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className="pill-btn"
                  style={{ height: 30, fontSize: '0.73rem', gap: 6 }}
                  onClick={() => {
                    setDraftColor(hex);
                    void navigator.clipboard?.writeText(hex).catch(() => {});
                  }}
                >
                  <span style={{ width: 14, height: 14, borderRadius: 4, background: hex, border: '1px solid var(--border-strong)' }} />
                  <span className="mono">{hex}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive Live Artboard Stage */}
      <div className="design-stage-frame">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={() => setDragLayerId(null)}
          onPointerCancel={() => setDragLayerId(null)}
          style={{
            maxWidth: '100%',
            maxHeight: 420,
            width: 'auto',
            height: 'auto',
            borderRadius: 10,
            boxShadow: 'var(--shadow-card)',
            touchAction: 'none',
            cursor: textLayers.length > 0 ? 'grab' : 'default',
          }}
        />
      </div>

      {/* Export Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          {targetDimensions.w} × {targetDimensions.h} px · 0 Bytes Uploaded
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void handleExport('png')}>
            Export PNG
          </button>
          <button type="button" className="pill-btn" disabled={busy} onClick={() => void handleExport('jpeg')}>
            JPG
          </button>
          <button type="button" className="pill-btn" disabled={busy} onClick={() => void handleExport('webp')}>
            WebP
          </button>
          <button type="button" className="pill-btn" disabled={busy} onClick={() => void handleExport('pdf')}>
            PDF
          </button>
          {exportUrl && (
            <a
              href={exportUrl}
              download={exportName}
              className="pill-btn"
              style={{ borderColor: 'var(--success-border)', color: 'var(--success)', textDecoration: 'none' }}
            >
              Download {exportName} ({Math.round(exportSize / 1024)} KB)
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

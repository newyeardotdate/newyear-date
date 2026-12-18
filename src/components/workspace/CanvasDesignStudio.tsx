import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { imagesToPdf } from '@/engines/pdf-engine';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';
import { UploadTrayIcon } from '@/components/icons/AtelierIcons';

type DesignTab = 'canvas' | 'adjust' | 'text' | 'colors';
type FrameStyle = 'none' | 'macos' | 'phone' | 'shadow';
type FontStyleKind = 'sans' | 'cursive' | 'mono';
type PixelEffect =
  | 'none'
  | 'sharpen'
  | 'emboss'
  | 'sketch'
  | 'pixelate'
  | 'halftone'
  | 'posterize'
  | 'threshold'
  | 'duotone'
  | 'vignette'
  | 'grain'
  | 'protanopia'
  | 'greenscreen';

interface BrushStroke {
  id: string;
  color: string;
  sizePx: number;
  points: { xPct: number; yPct: number }[];
}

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
  if (
    slug.includes('filter') ||
    slug.includes('blur') ||
    slug.includes('redact') ||
    slug.includes('grayscale') ||
    slug.includes('sepia') ||
    slug.includes('invert') ||
    slug.includes('sharpen') ||
    slug.includes('emboss') ||
    slug.includes('edge-detection') ||
    slug.includes('pixel-art') ||
    slug.includes('halftone') ||
    slug.includes('duotone') ||
    slug.includes('vignette') ||
    slug.includes('film-grain') ||
    slug.includes('color-blindness') ||
    slug.includes('hue') ||
    slug.includes('draw') ||
    slug.includes('paint')
  ) {
    return 'adjust';
  }
  return 'canvas';
}

function defaultEffectForSlug(slug: string): PixelEffect {
  if (slug.includes('sharpen')) return 'sharpen';
  if (slug.includes('emboss')) return 'emboss';
  if (slug.includes('edge-detection') || slug.includes('sketch')) return 'sketch';
  if (slug.includes('pixel-art') || slug.includes('pixelate')) return 'pixelate';
  if (slug.includes('halftone')) return 'halftone';
  if (slug.includes('posterize')) return 'posterize';
  if (slug.includes('threshold')) return 'threshold';
  if (slug.includes('duotone')) return 'duotone';
  if (slug.includes('vignette')) return 'vignette';
  if (slug.includes('film-grain') || slug.includes('grain')) return 'grain';
  if (slug.includes('color-blindness')) return 'protanopia';
  if (slug.includes('green-screen')) return 'greenscreen';
  return 'none';
}

function applyPixelEffectToCanvas(ctx: CanvasRenderingContext2D, w: number, h: number, effect: PixelEffect): void {
  if (effect === 'none') return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  if (effect === 'sharpen' || effect === 'emboss' || effect === 'sketch') {
    const src = new Uint8ClampedArray(d);
    const k =
      effect === 'sharpen'
        ? [0, -1, 0, -1, 5, -1, 0, -1, 0]
        : effect === 'emboss'
          ? [-2, -1, 0, -1, 1, 1, 0, 1, 2]
          : [-1, -1, -1, -1, 8, -1, -1, -1, -1];
    const bias = effect === 'emboss' ? 128 : 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let r = bias;
        let g = bias;
        let b = bias;
        let ki = 0;
        for (let ky = -1; ky <= 1; ky++) {
          const rowOff = (y + ky) * w;
          for (let kx = -1; kx <= 1; kx++) {
            const p = (rowOff + (x + kx)) * 4;
            const wt = k[ki++];
            r += src[p] * wt;
            g += src[p + 1] * wt;
            b += src[p + 2] * wt;
          }
        }
        const out = (y * w + x) * 4;
        if (effect === 'sketch') {
          const edge = Math.min(255, Math.max(0, 255 - Math.round((r + g + b) / 3)));
          d[out] = edge;
          d[out + 1] = edge;
          d[out + 2] = edge;
        } else {
          d[out] = r < 0 ? 0 : r > 255 ? 255 : r;
          d[out + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
          d[out + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  if (effect === 'pixelate' || effect === 'halftone') {
    const step = Math.max(6, Math.round(Math.min(w, h) / 72));
    if (effect === 'pixelate') {
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const p = (Math.min(h - 1, y + (step >> 1)) * w + Math.min(w - 1, x + (step >> 1))) * 4;
          ctx.fillStyle = `rgb(${d[p]},${d[p + 1]},${d[p + 2]})`;
          ctx.fillRect(x, y, step, step);
        }
      }
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1D1D1F';
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const p = (Math.min(h - 1, y + (step >> 1)) * w + Math.min(w - 1, x + (step >> 1))) * 4;
          const lum = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255;
          const r = Math.max(0.8, (1 - lum) * (step * 0.55));
          ctx.beginPath();
          ctx.arc(x + step / 2, y + step / 2, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return;
  }

  const cx = w / 2;
  const cy = h / 2;
  const maxDistSq = cx * cx + cy * cy || 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (effect === 'posterize') {
        d[i] = Math.round(r / 64) * 64;
        d[i + 1] = Math.round(g / 64) * 64;
        d[i + 2] = Math.round(b / 64) * 64;
      } else if (effect === 'threshold') {
        const bw = lum >= 128 ? 255 : 0;
        d[i] = bw;
        d[i + 1] = bw;
        d[i + 2] = bw;
      } else if (effect === 'duotone') {
        const t = lum / 255;
        d[i] = Math.round(28 + t * (242 - 28));
        d[i + 1] = Math.round(20 + t * (95 - 20));
        d[i + 2] = Math.round(32 + t * (108 - 32));
      } else if (effect === 'vignette') {
        const dx = x - cx;
        const dy = y - cy;
        const vig = 1 - Math.min(0.75, ((dx * dx + dy * dy) / maxDistSq) * 0.85);
        d[i] = Math.round(r * vig);
        d[i + 1] = Math.round(g * vig);
        d[i + 2] = Math.round(b * vig);
      } else if (effect === 'grain') {
        const n = (Math.sin(i * 12.9898) * 43758.5453 - Math.floor(Math.sin(i * 12.9898) * 43758.5453) - 0.5) * 34;
        d[i] = Math.max(0, Math.min(255, r + n));
        d[i + 1] = Math.max(0, Math.min(255, g + n));
        d[i + 2] = Math.max(0, Math.min(255, b + n));
      } else if (effect === 'protanopia') {
        d[i] = Math.min(255, Math.round(0.567 * r + 0.433 * g));
        d[i + 1] = Math.min(255, Math.round(0.558 * r + 0.442 * g));
        d[i + 2] = Math.min(255, Math.round(0.242 * g + 0.758 * b));
      } else if (effect === 'greenscreen') {
        if (g > 110 && g > r * 1.18 && g > b * 1.18) {
          d[i + 3] = 0;
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function applyToneCurveAndChromaPass(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    curveShadows: number;
    curveMids: number;
    curveHighs: number;
    warmth: number;
    chromaKnockout: boolean;
    chromaTolerance: number;
  },
  histCanvas: HTMLCanvasElement | null,
) {
  const needsPixelEdit =
    opts.curveShadows !== 0 ||
    opts.curveMids !== 0 ||
    opts.curveHighs !== 0 ||
    opts.warmth !== 0 ||
    opts.chromaKnockout;

  if (!needsPixelEdit && !histCanvas) return;

  if (needsPixelEdit) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const lut = new Uint8ClampedArray(256);
    for (let x = 0; x < 256; x++) {
      const t = x / 255;
      const wShadow = Math.max(0, 1 - t * 2.2);
      const wMid = Math.max(0, 1 - Math.abs(t - 0.5) * 2.4);
      const wHigh = Math.max(0, (t - 0.45) * 2.0);
      const delta =
        wShadow * opts.curveShadows +
        wMid * opts.curveMids +
        wHigh * opts.curveHighs;
      lut[x] = Math.max(0, Math.min(255, Math.round(x + delta)));
    }
    const keyR = d[0];
    const keyG = d[1];
    const keyB = d[2];
    const warmShift = opts.warmth * 0.65;
    for (let i = 0; i < d.length; i += 4) {
      const rawR = d[i];
      const rawG = d[i + 1];
      const rawB = d[i + 2];
      if (opts.chromaKnockout) {
        const dist = Math.abs(rawR - keyR) + Math.abs(rawG - keyG) + Math.abs(rawB - keyB);
        if (dist <= opts.chromaTolerance * 2.6) {
          d[i + 3] = 0;
        }
      }
      let r = lut[rawR];
      let g = lut[rawG];
      let b = lut[rawB];
      if (warmShift !== 0) {
        r = Math.max(0, Math.min(255, Math.round(r + warmShift)));
        b = Math.max(0, Math.min(255, Math.round(b - warmShift)));
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  if (histCanvas) {
    const thumb = document.createElement('canvas');
    thumb.width = 64;
    thumb.height = 48;
    const tCtx = thumb.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(ctx.canvas, 0, 0, 64, 48);
      const td = tCtx.getImageData(0, 0, 64, 48).data;
      const bins = new Uint32Array(32);
      for (let i = 0; i < td.length; i += 4) {
        if (td[i + 3] < 16) continue;
        const lum = Math.min(31, Math.floor((0.299 * td[i] + 0.587 * td[i + 1] + 0.114 * td[i + 2]) / 8));
        bins[lum]++;
      }
      const maxBin = Math.max(1, ...Array.from(bins));
      const hCtx = histCanvas.getContext('2d');
      if (hCtx) {
        const hw = histCanvas.width;
        const hh = histCanvas.height;
        hCtx.clearRect(0, 0, hw, hh);
        const bw = hw / 32;
        for (let i = 0; i < 32; i++) {
          const barH = Math.max(2, (bins[i] / maxBin) * (hh - 4));
          hCtx.fillStyle = i < 10 ? '#64748B' : i > 21 ? '#B91C2B' : '#1D1D1F';
          hCtx.fillRect(i * bw + 0.5, hh - barH, Math.max(1.5, bw - 1), barH);
        }
      }
    }
  }
}

async function buildIcoFromCanvas(sourceCanvas: HTMLCanvasElement): Promise<Uint8Array> {
  const iconCanvas = document.createElement('canvas');
  iconCanvas.width = 64;
  iconCanvas.height = 64;
  const ictx = iconCanvas.getContext('2d');
  if (ictx) {
    ictx.drawImage(sourceCanvas, 0, 0, 64, 64);
  }
  const pngBlob = await new Promise<Blob>((resolve, reject) =>
    iconCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('ICO PNG encode failed'))), 'image/png'),
  );
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const out = new Uint8Array(22 + pngBytes.length);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, 0, true);
  dv.setUint16(2, 1, true); // ICO type
  dv.setUint16(4, 1, true); // 1 image
  out[6] = 64; // width
  out[7] = 64; // height
  out[8] = 0;
  out[9] = 0;
  dv.setUint16(10, 1, true);
  dv.setUint16(12, 32, true);
  dv.setUint32(14, pngBytes.length, true);
  dv.setUint32(18, 22, true);
  out.set(pngBytes, 22);
  return out;
}

export const CanvasDesignStudio: React.FC<CanvasDesignStudioProps> = ({
  tool,
  loadedFiles,
  onLoadSampleFile,
  onSuccess,
}) => {
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);
  const toolParams = useWorkspaceStore((s) => s.toolParams);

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
  const [cropZoomPct, setCropZoomPct] = useState(100);
  const [cropPanX, setCropPanX] = useState(0);
  const [cropPanY, setCropPanY] = useState(0);

  // Adjustments
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [blurPx, setBlurPx] = useState(0);
  const [sepiaPct, setSepiaPct] = useState(tool.slug.includes('sepia') ? 90 : 0);
  const [grayscalePct, setGrayscalePct] = useState(tool.slug.includes('grayscale') ? 100 : 0);
  const [invertPct, setInvertPct] = useState(tool.slug.includes('invert') ? 100 : 0);
  const [hueDeg, setHueDeg] = useState(0);
  const [pixelEffect, setPixelEffect] = useState<PixelEffect>(() => defaultEffectForSlug(tool.slug));
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);

  // Brush Draw Mode & Layers
  const [brushMode, setBrushMode] = useState(
    tool.slug.includes('draw') || tool.slug.includes('paint') || tool.slug.includes('freehand'),
  );
  const [brushColor, setBrushColor] = useState('#B91C2B');
  const [brushSize, setBrushSize] = useState(8);
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);
  const activeStrokeIdRef = useRef<string | null>(null);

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
  const [draftSizePx, setDraftSizePx] = useState(48);
  const [overlayLogoImg, setOverlayLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoScalePct, setLogoScalePct] = useState(18);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [curveShadows, setCurveShadows] = useState(0);
  const [curveMids, setCurveMids] = useState(0);
  const [curveHighs, setCurveHighs] = useState(0);
  const [warmth, setWarmth] = useState(0);
  const [chromaKnockout, setChromaKnockout] = useState(false);
  const [chromaTolerance, setChromaTolerance] = useState(38);
  const [showThirdsGrid, setShowThirdsGrid] = useState(false);
  const [redactions, setRedactions] = useState<RedactBox[]>([]);
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);

  type CanvasSnapshot = {
    presetId: string;
    bgId: string;
    frame: 'none' | 'shadow' | 'macos' | 'phone';
    paddingPct: number;
    radiusPct: number;
    cropZoomPct: number;
    cropPanX: number;
    cropPanY: number;
    brightness: number;
    contrast: number;
    saturation: number;
    blurPx: number;
    sepiaPct: number;
    grayscalePct: number;
    invertPct: number;
    hueDeg: number;
    pixelEffect: PixelEffect;
    rotateDeg: 0 | 90 | 180 | 270;
    flipH: boolean;
    textLayers: TextLayer[];
    redactions: RedactBox[];
    strokes: BrushStroke[];
  };
  type HistoryAction =
    | { type: 'push'; snap: CanvasSnapshot }
    | { type: 'undo' }
    | { type: 'redo' };

  const [historyState, dispatchHistory] = useReducer(
    (state: { stack: CanvasSnapshot[]; idx: number }, action: HistoryAction) => {
      if (action.type === 'push') {
        const curHead = state.stack[state.idx];
        if (curHead && JSON.stringify(curHead) === JSON.stringify(action.snap)) return state;
        const sliced = state.stack.slice(0, state.idx + 1);
        const next = [...sliced, action.snap].slice(-25);
        return { stack: next, idx: next.length - 1 };
      }
      if (action.type === 'undo') {
        return state.idx > 0 ? { ...state, idx: state.idx - 1 } : state;
      }
      return state.idx < state.stack.length - 1 ? { ...state, idx: state.idx + 1 } : state;
    },
    { stack: [], idx: -1 },
  );
  const historyStack = historyState.stack;
  const historyIdx = historyState.idx;
  const skipHistoryRef = useRef(false);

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
    setPixelEffect(defaultEffectForSlug(tool.slug));
    setBrushMode(tool.slug.includes('draw') || tool.slug.includes('paint') || tool.slug.includes('freehand'));
  }, [tool.slug]);

  useEffect(() => {
    if (!toolParams || (!toolParams.tplPreset && !toolParams.tplHeadline)) return;
    if (typeof toolParams.tplPreset === 'string') setPresetId(toolParams.tplPreset);
    if (typeof toolParams.tplBg === 'string') setBgId(toolParams.tplBg);
    if (typeof toolParams.tplFrame === 'string') setFrame(toolParams.tplFrame as FrameStyle);
    if (typeof toolParams.tplPad === 'number') setPaddingPct(toolParams.tplPad);
    if (typeof toolParams.tplRadius === 'number') setRadiusPct(toolParams.tplRadius);
    if (typeof toolParams.tplWarmth === 'number') setWarmth(toolParams.tplWarmth);
    if (typeof toolParams.tplSaturation === 'number') setSaturation(toolParams.tplSaturation);
    if (typeof toolParams.tplContrast === 'number') setContrast(toolParams.tplContrast);
    if (typeof toolParams.tplGrayscale === 'number') setGrayscalePct(toolParams.tplGrayscale);
    if (typeof toolParams.tplCurveShadows === 'number') setCurveShadows(toolParams.tplCurveShadows);
    if (typeof toolParams.tplCurveHighs === 'number') setCurveHighs(toolParams.tplCurveHighs);
    if (typeof toolParams.tplEffect === 'string') setPixelEffect(toolParams.tplEffect as PixelEffect);

    const layers: TextLayer[] = [];
    const col = typeof toolParams.tplTextColor === 'string' ? toolParams.tplTextColor : '#FFFFFF';
    const font = (typeof toolParams.tplFont === 'string' ? toolParams.tplFont : 'sans') as FontStyleKind;
    if (typeof toolParams.tplHeadline === 'string' && toolParams.tplHeadline.trim()) {
      layers.push({
        id: `tpl-h-${Date.now()}`,
        text: toolParams.tplHeadline.trim(),
        xPct: 0.5,
        yPct: 0.44,
        sizePx: 54,
        color: col,
        font,
      });
    }
    if (typeof toolParams.tplSubhead === 'string' && toolParams.tplSubhead.trim()) {
      layers.push({
        id: `tpl-s-${Date.now()}`,
        text: toolParams.tplSubhead.trim(),
        xPct: 0.5,
        yPct: 0.64,
        sizePx: 28,
        color: col,
        font: 'mono',
      });
    }
    if (layers.length > 0) setTextLayers(layers);
  }, [toolParams]);

  useEffect(() => {
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      return;
    }
    const snap: CanvasSnapshot = {
      presetId,
      bgId,
      frame,
      paddingPct,
      radiusPct,
      cropZoomPct,
      cropPanX,
      cropPanY,
      brightness,
      contrast,
      saturation,
      blurPx,
      sepiaPct,
      grayscalePct,
      invertPct,
      hueDeg,
      pixelEffect,
      rotateDeg,
      flipH,
      textLayers,
      redactions,
      strokes,
    };
    const t = setTimeout(() => {
      dispatchHistory({ type: 'push', snap });
    }, 180);
    return () => clearTimeout(t);
  }, [
    presetId, bgId, frame, paddingPct, radiusPct, cropZoomPct, cropPanX, cropPanY,
    brightness, contrast, saturation, blurPx, sepiaPct, grayscalePct, invertPct,
    hueDeg, pixelEffect, rotateDeg, flipH, textLayers, redactions, strokes,
  ]);

  const applyCanvasSnapshot = (snap: CanvasSnapshot) => {
    skipHistoryRef.current = true;
    setPresetId(snap.presetId);
    setBgId(snap.bgId);
    setFrame(snap.frame);
    setPaddingPct(snap.paddingPct);
    setRadiusPct(snap.radiusPct);
    setCropZoomPct(snap.cropZoomPct);
    setCropPanX(snap.cropPanX);
    setCropPanY(snap.cropPanY);
    setBrightness(snap.brightness);
    setContrast(snap.contrast);
    setSaturation(snap.saturation);
    setBlurPx(snap.blurPx);
    setSepiaPct(snap.sepiaPct);
    setGrayscalePct(snap.grayscalePct);
    setInvertPct(snap.invertPct);
    setHueDeg(snap.hueDeg);
    setPixelEffect(snap.pixelEffect);
    setRotateDeg(snap.rotateDeg);
    setFlipH(snap.flipH);
    setTextLayers(snap.textLayers);
    setRedactions(snap.redactions);
    setStrokes(snap.strokes);
  };

  const handleUndoCanvas = () => {
    if (historyIdx <= 0) return;
    const target = historyStack[historyIdx - 1];
    dispatchHistory({ type: 'undo' });
    if (target) applyCanvasSnapshot(target);
  };

  const handleRedoCanvas = () => {
    if (historyIdx < 0 || historyIdx >= historyStack.length - 1) return;
    const target = historyStack[historyIdx + 1];
    dispatchHistory({ type: 'redo' });
    if (target) applyCanvasSnapshot(target);
  };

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
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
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
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) blur(${blurPx}px) sepia(${sepiaPct}%) grayscale(${grayscalePct}%) invert(${invertPct}%) hue-rotate(${hueDeg}deg)`;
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
      const zoomScale = cropZoomPct / 100;
      const panShiftX = (cropPanX / 100) * innerW;
      const panShiftY = (cropPanY / 100) * contentH;
      ctx.translate(panShiftX, panShiftY);
      ctx.scale(zoomScale, zoomScale);
      ctx.drawImage(loadedBitmap, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      // Clean Canva-like starter graphic card when designing from scratch
      ctx.fillStyle = bg.id === 'obsidian' ? 'rgba(255,255,255,0.06)' : 'rgba(29,29,31,0.05)';
      ctx.fillRect(padX, padY + headerOffset, innerW, innerH - headerOffset);
    }

    ctx.restore();

    if (pixelEffect !== 'none') {
      applyPixelEffectToCanvas(ctx, w, h, pixelEffect);
    }

    applyToneCurveAndChromaPass(
      ctx,
      w,
      h,
      {
        curveShadows,
        curveMids,
        curveHighs,
        warmth,
        chromaKnockout,
        chromaTolerance,
      },
      histCanvasRef.current,
    );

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

    // 3b. Freehand Brush Strokes
    for (const stroke of strokes) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = Math.max(2, (stroke.sizePx / 1080) * w);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      stroke.points.forEach((pt, idx) => {
        const px = pt.xPct * w;
        const py = pt.yPct * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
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

    // 5. Optional Image / Logo Watermark Layer
    if (overlayLogoImg) {
      const targetLogoW = Math.max(24, Math.round((w * logoScalePct) / 100));
      const logoAspect = overlayLogoImg.naturalWidth / Math.max(1, overlayLogoImg.naturalHeight);
      const targetLogoH = Math.round(targetLogoW / logoAspect);
      const lx = w - targetLogoW - Math.round(w * 0.04);
      const ly = h - targetLogoH - Math.round(h * 0.04);
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.drawImage(overlayLogoImg, lx, ly, targetLogoW, targetLogoH);
      ctx.restore();
    }
  }, [
    targetDimensions,
    bgId,
    paddingPct,
    radiusPct,
    cropZoomPct,
    cropPanX,
    cropPanY,
    frame,
    loadedBitmap,
    overlayLogoImg,
    logoScalePct,
    brightness,
    contrast,
    saturation,
    blurPx,
    sepiaPct,
    grayscalePct,
    invertPct,
    hueDeg,
    pixelEffect,
    curveShadows,
    curveMids,
    curveHighs,
    warmth,
    chromaKnockout,
    chromaTolerance,
    rotateDeg,
    flipH,
    redactions,
    strokes,
    textLayers,
  ]);

  useEffect(() => {
    redrawArtboard();
  }, [redrawArtboard]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const yPct = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    if (brushMode) {
      const id = `stroke-${Date.now()}`;
      activeStrokeIdRef.current = id;
      canvasRef.current.setPointerCapture(e.pointerId);
      setStrokes((prev) => [...prev, { id, color: brushColor, sizePx: brushSize, points: [{ xPct, yPct }] }]);
      return;
    }
    if (textLayers.length === 0) return;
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
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const yPct = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    if (brushMode && activeStrokeIdRef.current) {
      const sid = activeStrokeIdRef.current;
      setStrokes((prev) => prev.map((st) => (st.id === sid ? { ...st, points: [...st.points, { xPct, yPct }] } : st)));
      return;
    }
    if (!dragLayerId) return;
    setTextLayers((prev) =>
      prev.map((l) =>
        l.id === dragLayerId
          ? { ...l, xPct: Math.max(0.05, Math.min(0.95, xPct)), yPct: Math.max(0.05, Math.min(0.95, yPct)) }
          : l,
      ),
    );
  };

  const handleExport = async (fmt: 'png' | 'jpeg' | 'webp' | 'pdf' | 'ico') => {
    if (!canvasRef.current) return;
    setBusy(true);
    try {
      let finalBlob: Blob;
      let finalMime: string;
      let ext: string = fmt === 'jpeg' ? 'jpg' : fmt;

      if (fmt === 'ico') {
        const icoBytes = await buildIcoFromCanvas(canvasRef.current);
        finalBlob = new Blob([icoBytes as Uint8Array<ArrayBuffer>], { type: 'image/x-icon' });
        finalMime = 'image/x-icon';
        ext = 'ico';
      } else {
        const mime = fmt === 'png' || fmt === 'pdf' ? 'image/png' : `image/${fmt}`;
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvasRef.current!.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), mime, 0.92),
        );
        finalBlob = blob;
        finalMime = mime;
        if (fmt === 'pdf') {
          const pdfBytes = await imagesToPdf([{ buffer: await blob.arrayBuffer(), mime: 'image/png' }]);
          finalBlob = new Blob([pdfBytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
          finalMime = 'application/pdf';
          ext = 'pdf';
        }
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

        <div style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto', flexShrink: 0, alignItems: 'center' }}>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 30, fontSize: '0.72rem', padding: '0 8px' }}
            disabled={historyIdx <= 0}
            onClick={handleUndoCanvas}
            title="Undo canvas edit"
          >
            Undo
          </button>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 30, fontSize: '0.72rem', padding: '0 8px' }}
            disabled={historyIdx < 0 || historyIdx >= historyStack.length - 1}
            onClick={handleRedoCanvas}
            title="Redo canvas edit"
          >
            Redo
          </button>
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

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Padding {paddingPct}%
              <input type="range" min={0} max={24} value={paddingPct} onChange={(e) => setPaddingPct(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Corners {radiusPct}%
              <input type="range" min={0} max={50} value={radiusPct} onChange={(e) => setRadiusPct(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Crop Zoom {cropZoomPct}%
              <input type="range" min={100} max={250} value={cropZoomPct} onChange={(e) => setCropZoomPct(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Pan X {cropPanX}%
              <input type="range" min={-50} max={50} value={cropPanX} onChange={(e) => setCropPanX(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Pan Y {cropPanY}%
              <input type="range" min={-50} max={50} value={cropPanY} onChange={(e) => setCropPanY(Number(e.target.value))} />
            </label>
            {(cropZoomPct !== 100 || cropPanX !== 0 || cropPanY !== 0) && (
              <button
                type="button"
                className="pill-btn"
                style={{ height: 26, fontSize: '0.71rem' }}
                onClick={() => {
                  setCropZoomPct(100);
                  setCropPanX(0);
                  setCropPanY(0);
                }}
              >
                Reset Crop
              </button>
            )}
            <button
              type="button"
              className={showThirdsGrid ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 26, fontSize: '0.71rem' }}
              onClick={() => setShowThirdsGrid((v) => !v)}
            >
              {showThirdsGrid ? 'Grid: ON' : 'Rule of 3rds Grid'}
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 26, fontSize: '0.71rem' }}
              onClick={() => {
                setPresetId('og');
                setBgId('obsidian');
                setFrame('macos');
                setPaddingPct(10);
                setRadiusPct(12);
                setTextLayers([
                  {
                    id: `tpl-${Date.now()}`,
                    text: 'Ship 100% In Browser · 2027 Ready',
                    xPct: 0.5,
                    yPct: 0.86,
                    sizePx: 42,
                    color: '#FFFFFF',
                    font: 'sans',
                  },
                ]);
              }}
            >
              Look: 2027 Launch Card
            </button>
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
                setHueDeg(0);
                setPixelEffect('none');
                setRedactions([]);
                setStrokes([]);
              }}
            >
              Reset
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>PhotoQuill Effects:</span>
            {(
              [
                ['none', 'Normal'],
                ['sharpen', 'Sharpen'],
                ['emboss', 'Emboss'],
                ['sketch', 'Edge Sketch'],
                ['pixelate', 'Pixelate'],
                ['halftone', 'Halftone'],
                ['posterize', 'Posterize'],
                ['threshold', 'Threshold'],
                ['duotone', 'Duotone'],
                ['vignette', 'Vignette'],
                ['grain', 'Film Grain'],
                ['protanopia', 'Color-Blind Sim'],
              ] as const
            ).map(([efId, efLabel]) => (
              <button
                key={efId}
                type="button"
                className={pixelEffect === efId ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 25, fontSize: '0.7rem', padding: '0 8px' }}
                onClick={() => setPixelEffect(efId)}
              >
                {efLabel}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className={brushMode ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 27, fontSize: '0.72rem' }}
              onClick={() => setBrushMode((v) => !v)}
            >
              {brushMode ? 'Brush Active (Drag Canvas)' : 'Brush Draw'}
            </button>
            {brushMode && (
              <>
                <input
                  type="color"
                  value={brushColor}
                  aria-label="Brush color"
                  onChange={(e) => setBrushColor(e.target.value)}
                  style={{ width: 28, height: 26, border: 'none', background: 'transparent' }}
                />
                <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Size {brushSize}
                  <input type="range" min={2} max={36} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} />
                </label>
              </>
            )}
            {strokes.length > 0 && (
              <button
                type="button"
                className="pill-btn"
                style={{ height: 27, fontSize: '0.72rem' }}
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              >
                Undo Brush ({strokes.length})
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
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
              Hue Shift ({hueDeg}°)
              <input type="range" min={-180} max={180} value={hueDeg} onChange={(e) => setHueDeg(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Blur ({blurPx}px)
              <input type="range" min={0} max={16} value={blurPx} onChange={(e) => setBlurPx(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Warmth ({warmth > 0 ? `+${warmth}` : warmth})
              <input type="range" min={-60} max={60} value={warmth} onChange={(e) => setWarmth(Number(e.target.value))} />
            </label>
          </div>

          {/* Photopea Tone Curve & Live Luma Histogram + Corner Chroma Knock-Out */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Live Luma Histogram</span>
              <canvas
                ref={histCanvasRef}
                width={176}
                height={42}
                style={{ borderRadius: 6, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}
              />
            </div>
            <div style={{ flex: 1, minWidth: 210, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
              <label style={{ fontSize: '0.71rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                Curve Shadows ({curveShadows})
                <input type="range" min={-48} max={48} value={curveShadows} onChange={(e) => setCurveShadows(Number(e.target.value))} />
              </label>
              <label style={{ fontSize: '0.71rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                Curve Mids ({curveMids})
                <input type="range" min={-48} max={48} value={curveMids} onChange={(e) => setCurveMids(Number(e.target.value))} />
              </label>
              <label style={{ fontSize: '0.71rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                Curve Highs ({curveHighs})
                <input type="range" min={-48} max={48} value={curveHighs} onChange={(e) => setCurveHighs(Number(e.target.value))} />
              </label>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className={chromaKnockout ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 27, fontSize: '0.71rem' }}
                onClick={() => setChromaKnockout((v) => !v)}
              >
                {chromaKnockout ? 'Backdrop Knocked Out' : 'Magic Solid BG Cutout'}
              </button>
              {chromaKnockout && (
                <label style={{ fontSize: '0.71rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Tol {chromaTolerance}
                  <input type="range" min={8} max={90} value={chromaTolerance} onChange={(e) => setChromaTolerance(Number(e.target.value))} />
                </label>
              )}
            </div>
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
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Size {draftSizePx}px
              <input
                type="range"
                min={20}
                max={96}
                value={draftSizePx}
                onChange={(e) => {
                  const sz = Number(e.target.value);
                  setDraftSizePx(sz);
                  setTextLayers((prev) =>
                    prev.length > 0 ? prev.map((item, idx) => (idx === prev.length - 1 ? { ...item, sizePx: sz } : item)) : prev,
                  );
                }}
              />
            </label>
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
                    sizePx: draftSizePx,
                    color: draftColor,
                    font: draftFont,
                  },
                ]);
              }}
            >
              + Add to Canvas
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const url = URL.createObjectURL(file);
                const img = new Image();
                img.onload = () => {
                  setOverlayLogoImg(img);
                  URL.revokeObjectURL(url);
                };
                img.src = url;
                e.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              className="pill-btn"
              style={{ height: 28, fontSize: '0.72rem' }}
              onClick={() => logoInputRef.current?.click()}
            >
              {overlayLogoImg ? 'Replace Logo / Sticker' : '+ Overlay Logo / Image'}
            </button>
            {overlayLogoImg && (
              <>
                <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Logo Size {logoScalePct}%
                  <input type="range" min={8} max={45} value={logoScalePct} onChange={(e) => setLogoScalePct(Number(e.target.value))} />
                </label>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 26, fontSize: '0.71rem' }}
                  onClick={() => setOverlayLogoImg(null)}
                >
                  Remove Logo
                </button>
              </>
            )}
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
      <div className="design-stage-frame" style={{ position: 'relative' }}>
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={() => {
            setDragLayerId(null);
            activeStrokeIdRef.current = null;
          }}
          onPointerCancel={() => {
            setDragLayerId(null);
            activeStrokeIdRef.current = null;
          }}
          style={{
            maxWidth: '100%',
            maxHeight: 420,
            width: 'auto',
            height: 'auto',
            borderRadius: 10,
            boxShadow: 'var(--shadow-card)',
            touchAction: 'none',
            cursor: brushMode ? 'crosshair' : textLayers.length > 0 ? 'grab' : 'default',
          }}
        />
        {showThirdsGrid && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 12,
              pointerEvents: 'none',
              border: '1px dashed rgba(185, 28, 43, 0.45)',
              backgroundImage:
                'linear-gradient(to right, transparent 33%, rgba(185,28,43,0.3) 33.3%, transparent 33.6%, transparent 66%, rgba(185,28,43,0.3) 66.3%, transparent 66.6%), linear-gradient(to bottom, transparent 33%, rgba(185,28,43,0.3) 33.3%, transparent 33.6%, transparent 66%, rgba(185,28,43,0.3) 66.3%, transparent 66.6%)',
            }}
          />
        )}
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
          <button type="button" className="pill-btn" disabled={busy} onClick={() => void handleExport('ico')}>
            ICO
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

import React, { useEffect, useRef, useState } from 'react';

interface PanelProps {
  onSuccess?: (msg: string) => void;
}

/** 1. Transparent Draw-to-PNG / SVG E-Signature Pad */
export const SignaturePadPanel: React.FC<PanelProps> = ({ onSuccess }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const strokesRef = useRef<{ x: number; y: number }[][]>([]);

  const [inkColor, setInkColor] = useState<'#1D1D1F' | '#0A3D91' | '#0F6E6A'>('#1D1D1F');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasInk, setHasInk] = useState(false);

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPt(e);
    drawingRef.current = true;
    lastPtRef.current = pt;
    strokesRef.current.push([pt]);
    setHasInk(true);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getPt(e);
    const prev = lastPtRef.current ?? pt;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
    strokesRef.current[strokesRef.current.length - 1]?.push(pt);
  };

  const handleUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    strokesRef.current = [];
    setHasInk(false);
  };

  const downloadPng = () => {
    if (!canvasRef.current || !hasInk) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signature-transparent.png';
    a.click();
    onSuccess?.('Exported transparent PNG signature locally.');
  };

  const downloadSvg = () => {
    if (!hasInk) return;
    const paths = strokesRef.current
      .filter((st) => st.length > 0)
      .map((st) => {
        const d = st
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ');
        return `<path d="${d}" fill="none" stroke="${inkColor}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
      })
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200">${paths}</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signature.svg';
    a.click();
    URL.revokeObjectURL(url);
    onSuccess?.('Exported crisp vector SVG signature locally.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Ink:</span>
          {(
            [
              ['Black', '#1D1D1F'],
              ['Blue', '#0A3D91'],
              ['Teal', '#0F6E6A'],
            ] as const
          ).map(([label, hex]) => (
            <button
              key={hex}
              type="button"
              className={inkColor === hex ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 28, fontSize: '0.74rem', padding: '0 10px' }}
              onClick={() => setInkColor(hex)}
            >
              {label}
            </button>
          ))}
        </div>
        <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
          Weight {strokeWidth}px
          <input type="range" min={2} max={7} value={strokeWidth} onChange={(e) => setStrokeWidth(Number(e.target.value))} />
        </label>
      </div>

      <canvas
        ref={canvasRef}
        width={600}
        height={200}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        style={{
          width: '100%',
          height: 170,
          borderRadius: 12,
          border: '1.5px dashed var(--border-strong)',
          background: '#FFFFFF',
          touchAction: 'none',
          cursor: 'crosshair',
        }}
      />

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="pill-btn-primary" style={{ height: 34, fontSize: '0.79rem' }} disabled={!hasInk} onClick={downloadPng}>
          Download Transparent PNG
        </button>
        <button type="button" className="pill-btn" style={{ height: 34, fontSize: '0.79rem' }} disabled={!hasInk} onClick={downloadSvg}>
          Download SVG
        </button>
        <button type="button" className="pill-btn" style={{ height: 34, fontSize: '0.79rem' }} onClick={clearPad}>
          Clear Pad
        </button>
      </div>
    </div>
  );
};

/** 2. Passport & Visa Photo Print Sheet Maker */
export const PassportPhotoPanel: React.FC<{ loadedFiles: File[]; onSuccess?: (msg: string) => void }> = ({
  loadedFiles,
  onSuccess,
}) => {
  const [preset, setPreset] = useState<'us' | 'eu' | 'square'>('us');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localPhoto, setLocalPhoto] = useState<File | null>(() => loadedFiles[0] ?? null);

  useEffect(() => {
    if (loadedFiles[0]) setLocalPhoto(loadedFiles[0]);
  }, [loadedFiles]);

  const specs = {
    us: { label: 'US Passport (2 x 2 in · 600x600px)', w: 600, h: 600 },
    eu: { label: 'EU / UK Visa (35 x 45 mm · 413x531px)', w: 413, h: 531 },
    square: { label: 'Exam / ID Square (35 x 35 mm · 413x413px)', w: 413, h: 413 },
  }[preset];

  const renderGridSheet = async (downloadGrid: boolean) => {
    const outCanvas = document.createElement('canvas');
    // Standard 4x6 inch @ 300 DPI printable sheet (1800 x 1200) or single portrait
    outCanvas.width = downloadGrid ? 1800 : specs.w;
    outCanvas.height = downloadGrid ? 1200 : specs.h;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    let bmp: ImageBitmap | null = null;
    if (localPhoto && localPhoto.type.startsWith('image/')) {
      try {
        bmp = await createImageBitmap(localPhoto);
      } catch {
        bmp = null;
      }
    }

    const drawPortrait = (dx: number, dy: number, dw: number, dh: number) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(dx, dy, dw, dh);
      if (bmp) {
        const scale = Math.max(dw / bmp.width, dh / bmp.height);
        const sw = dw / scale;
        const sh = dh / scale;
        const sx = (bmp.width - sw) / 2;
        const sy = Math.max(0, (bmp.height - sh) / 3);
        ctx.drawImage(bmp, sx, sy, sw, sh, dx, dy, dw, dh);
      } else {
        // Minimal clean biometric silhouette placeholder if user hasn't dropped a selfie yet
        ctx.fillStyle = '#F3F4F6';
        ctx.fillRect(dx, dy, dw, dh);
        ctx.fillStyle = '#9CA3AF';
        ctx.beginPath();
        ctx.arc(dx + dw / 2, dy + dh * 0.38, dw * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(dx + dw / 2, dy + dh * 0.85, dw * 0.32, dh * 0.24, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#D1D5DB';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);
    };

    if (downloadGrid) {
      const cols = 2;
      const rows = 2;
      const gap = 48;
      const totalW = cols * specs.w + (cols - 1) * gap;
      const totalH = rows * specs.h + (rows - 1) * gap;
      const startX = Math.max(20, (1800 - totalW) / 2);
      const startY = Math.max(20, (1200 - totalH) / 2);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          drawPortrait(startX + c * (specs.w + gap), startY + r * (specs.h + gap), specs.w, specs.h);
        }
      }
    } else {
      drawPortrait(0, 0, specs.w, specs.h);
    }

    const url = outCanvas.toDataURL('image/png');
    setPreviewUrl(url);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadGrid ? `passport-4x6-sheet-${preset}.png` : `passport-single-${preset}.png`;
    a.click();
    onSuccess?.(`Exported ${downloadGrid ? '4x6 print sheet' : 'single photo'} (${specs.w}x${specs.h}px) locally.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => setLocalPhoto(e.target.files?.[0] ?? null)}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {(
          [
            ['us', 'US 2x2 in'],
            ['eu', 'EU/UK 35x45mm'],
            ['square', 'Square 35x35mm'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={preset === k ? 'pill-btn-primary' : 'pill-btn'}
            style={{ height: 30, fontSize: '0.75rem' }}
            onClick={() => setPreset(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
        Target Spec: <strong style={{ color: 'var(--text-primary)' }}>{specs.label}</strong>
        {localPhoto ? ` · Loaded: ${localPhoto.name}` : ' · Optional: pick a portrait photo below'}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="pill-btn" style={{ height: 34, fontSize: '0.79rem' }} onClick={() => fileInputRef.current?.click()}>
          Choose Portrait Photo
        </button>
        <button type="button" className="pill-btn-primary" style={{ height: 34, fontSize: '0.79rem' }} onClick={() => void renderGridSheet(true)}>
          Export 4x6 Print Sheet
        </button>
        <button type="button" className="pill-btn" style={{ height: 34, fontSize: '0.79rem' }} onClick={() => void renderGridSheet(false)}>
          Export Single Cutout
        </button>
      </div>

      {previewUrl && (
        <img
          src={previewUrl}
          alt="Generated passport sheet preview"
          style={{ maxWidth: 320, borderRadius: 10, border: '1px solid var(--border-subtle)' }}
        />
      )}
    </div>
  );
};

/** 3. Display Dead Pixel, Color Bleed & Live Refresh Rate (Hz) Tester */
export const DeadPixelTesterPanel: React.FC = () => {
  const colors = ['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#F5F5F7'];
  const labels = ['Pure Black', 'Pure White', 'Pure Red', 'Pure Green', 'Pure Blue', 'Soft Gray'];
  const [colorIdx, setColorIdx] = useState(0);
  const [fullscreenActive, setFullscreenActive] = useState(false);
  const [measuredHz, setMeasuredHz] = useState<number | null>(null);

  useEffect(() => {
    let rafId = 0;
    let frames = 0;
    let start = performance.now();
    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - start;
      if (elapsed >= 600) {
        setMeasuredHz(Math.round((frames * 1000) / elapsed));
        frames = 0;
        start = now;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (!fullscreenActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenActive(false);
      else if (e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        setColorIdx((i) => (i + 1) % colors.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenActive, colors.length]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
        <span>Refresh Rate: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{measuredHz ? `~${measuredHz} Hz` : 'Measuring...'}</strong></span>
        <span>·</span>
        <span>Pixel Ratio: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{typeof window !== 'undefined' ? window.devicePixelRatio : 1}x</strong></span>
        <span>·</span>
        <span>Screen: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : 'Ready'}</strong></span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {labels.map((name, idx) => (
          <button
            key={name}
            type="button"
            className={colorIdx === idx ? 'pill-btn-primary' : 'pill-btn'}
            style={{ height: 30, fontSize: '0.74rem' }}
            onClick={() => setColorIdx(idx)}
          >
            {name}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setFullscreenActive(true)}
        style={{
          height: 110,
          borderRadius: 12,
          border: '1px solid var(--border-strong)',
          background: colors[colorIdx],
          color: colorIdx === 0 || colorIdx === 4 ? '#FFFFFF' : '#111111',
          fontWeight: 700,
          fontSize: '0.84rem',
          cursor: 'pointer',
        }}
      >
        Click to Launch Fullscreen {labels[colorIdx]} Check (Press Space to Cycle, Esc to Exit)
      </button>

      {fullscreenActive && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => setColorIdx((i) => (i + 1) % colors.length)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: colors[colorIdx],
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingBottom: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              padding: '8px 16px',
              borderRadius: 999,
              background: 'rgba(20, 20, 22, 0.78)',
              color: '#F5F5F7',
              fontSize: '0.78rem',
              display: 'flex',
              gap: 12,
              alignItems: 'center',
            }}
          >
            <span>{labels[colorIdx]} · Click screen or Space to cycle</span>
            <button
              type="button"
              onClick={() => setFullscreenActive(false)}
              style={{
                background: '#FFFFFF',
                color: '#111111',
                border: 'none',
                borderRadius: 999,
                padding: '3px 10px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Exit (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

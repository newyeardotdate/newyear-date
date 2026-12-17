export interface ImageProcessOptions {
  targetFormat: 'webp' | 'jpeg' | 'png';
  quality: number; // 0.1 to 1.0
  maxWidth?: number;
  rotateDeg?: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  filter?: 'none' | 'grayscale' | 'sepia' | 'invert' | 'blur';
}

export interface ImageProcessResult {
  buffer: ArrayBuffer;
  mime: string;
  extension: string;
  width: number;
  height: number;
}

export interface ImageInspectionReport {
  width: number;
  height: number;
  megapixels: string;
  aspectRatio: string;
  hasExifApp1Segment: boolean;
  byteLength: number;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function detectJpegExifMarker(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xe1) return true; // APP1 (EXIF / XMP)
    if (marker === 0xda) break; // SOS
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (len < 2) break;
    offset += 2 + len;
  }
  return false;
}

async function decodeToBitmap(buffer: ArrayBuffer, mime: string): Promise<ImageBitmap> {
  const blob = new Blob([buffer], { type: mime || 'image/png' });
  return createImageBitmap(blob);
}

async function encodeCanvas(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  mime: string,
  quality: number,
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: mime, quality });
  }
  return new Promise((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encode failed'))),
      mime,
      quality,
    );
  });
}

function makeCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return el;
}

export async function inspectImageBuffer(
  buffer: ArrayBuffer,
  mime: string,
): Promise<ImageInspectionReport> {
  const bitmap = await decodeToBitmap(buffer, mime);
  const w = bitmap.width;
  const h = bitmap.height;
  bitmap.close();

  const d = gcd(w, h) || 1;
  return {
    width: w,
    height: h,
    megapixels: ((w * h) / 1_000_000).toFixed(2),
    aspectRatio: `${Math.round(w / d)}:${Math.round(h / d)}`,
    hasExifApp1Segment: detectJpegExifMarker(new Uint8Array(buffer)),
    byteLength: buffer.byteLength,
  };
}

/**
 * Re-encodes an image cleanly via OffscreenCanvas (with HTMLCanvas fallback).
 * Re-encoding automatically strips all EXIF, GPS, and camera metadata while preserving pixels.
 */
export async function processImageBuffer(
  buffer: ArrayBuffer,
  inputMime: string,
  opts: ImageProcessOptions,
): Promise<ImageProcessResult> {
  const bitmap = await decodeToBitmap(buffer, inputMime);
  const rotate = opts.rotateDeg ?? 0;
  const swapped = rotate === 90 || rotate === 270;

  let targetW = swapped ? bitmap.height : bitmap.width;
  let targetH = swapped ? bitmap.width : bitmap.height;

  if (opts.maxWidth && opts.maxWidth > 0 && targetW > opts.maxWidth) {
    const ratio = opts.maxWidth / targetW;
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  const canvas = makeCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d') as
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D
    | null;
  if (!ctx) throw new Error('2D canvas context unavailable.');

  if (opts.filter && opts.filter !== 'none') {
    const filterMap: Record<NonNullable<ImageProcessOptions['filter']>, string> = {
      none: 'none',
      grayscale: 'grayscale(100%)',
      sepia: 'sepia(100%)',
      invert: 'invert(100%)',
      blur: 'blur(4px)',
    };
    ctx.filter = filterMap[opts.filter];
  }

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.scale(opts.flipHorizontal ? -1 : 1, opts.flipVertical ? -1 : 1);

  const drawW = swapped ? targetH : targetW;
  const drawH = swapped ? targetW : targetH;
  ctx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
  bitmap.close();

  const outMime =
    opts.targetFormat === 'jpeg'
      ? 'image/jpeg'
      : opts.targetFormat === 'png'
        ? 'image/png'
        : 'image/webp';
  const ext = opts.targetFormat === 'jpeg' ? 'jpg' : opts.targetFormat;
  const blob = await encodeCanvas(canvas, outMime, Math.max(0.1, Math.min(1, opts.quality)));
  const outBuf = await blob.arrayBuffer();

  return {
    buffer: outBuf,
    mime: outMime,
    extension: ext,
    width: targetW,
    height: targetH,
  };
}

export async function createSocialCropPack(
  buffer: ArrayBuffer,
  inputMime: string,
  ratios: { label: string; w: number; h: number }[] = [
    { label: 'instagram-1x1', w: 1, h: 1 },
    { label: 'portrait-4x5', w: 4, h: 5 },
    { label: 'reels-9x16', w: 9, h: 16 },
    { label: 'youtube-16x9', w: 16, h: 9 },
  ],
): Promise<{ name: string; data: Uint8Array }[]> {
  const bitmap = await decodeToBitmap(buffer, inputMime);
  const results: { name: string; data: Uint8Array }[] = [];

  for (const r of ratios) {
    const targetRatio = r.w / r.h;
    const srcRatio = bitmap.width / bitmap.height;
    let cropW = bitmap.width;
    let cropH = bitmap.height;
    if (srcRatio > targetRatio) {
      cropW = Math.round(bitmap.height * targetRatio);
    } else {
      cropH = Math.round(bitmap.width / targetRatio);
    }
    const sx = Math.round((bitmap.width - cropW) / 2);
    const sy = Math.round((bitmap.height - cropH) / 2);

    const canvas = makeCanvas(cropW, cropH);
    const ctx = canvas.getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (!ctx) continue;
    ctx.drawImage(bitmap, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
    const blob = await encodeCanvas(canvas, 'image/webp', 0.85);
    results.push({
      name: `${r.label}-${cropW}x${cropH}.webp`,
      data: new Uint8Array(await blob.arrayBuffer()),
    });
  }

  bitmap.close();
  return results;
}

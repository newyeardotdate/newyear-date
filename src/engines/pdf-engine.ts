import { PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface PdfFormFieldSpec {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  value: string | boolean;
  options?: string[];
}

export async function inspectPdfFormFields(buffer: ArrayBuffer): Promise<PdfFormFieldSpec[]> {
  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const fields = doc.getForm().getFields();
    const out: PdfFormFieldSpec[] = [];
    for (const f of fields.slice(0, 60)) {
      const name = f.getName();
      if (f instanceof PDFTextField) {
        out.push({ name, kind: 'text', value: f.getText() ?? '' });
      } else if (f instanceof PDFCheckBox) {
        out.push({ name, kind: 'checkbox', value: f.isChecked() });
      } else if (f instanceof PDFDropdown) {
        out.push({
          name,
          kind: 'dropdown',
          value: f.getSelected()[0] ?? '',
          options: f.getOptions(),
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export interface PdfInspectionReport {
  pageCount: number;
  byteLength: number;
  title: string;
  author: string;
  producer: string;
  creator: string;
  pages: { index: number; widthPt: number; heightPt: number; rotation: number }[];
}

function parsePageIndices(spec: string, totalPages: number): number[] {
  const clean = spec.trim().toLowerCase();
  if (!clean || clean === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  if (clean === 'odd') {
    return Array.from({ length: totalPages }, (_, i) => i).filter((i) => (i + 1) % 2 === 1);
  }
  if (clean === 'even') {
    return Array.from({ length: totalPages }, (_, i) => i).filter((i) => (i + 1) % 2 === 0);
  }
  if (clean === 'reverse') {
    return Array.from({ length: totalPages }, (_, i) => totalPages - 1 - i);
  }

  const indices: number[] = [];
  for (const part of clean.split(',')) {
    const seg = part.trim();
    if (!seg) continue;
    if (seg.includes('-')) {
      const [aStr, bStr] = seg.split('-');
      const a = Math.max(1, parseInt(aStr, 10) || 1);
      const b = Math.min(totalPages, parseInt(bStr, 10) || totalPages);
      for (let p = a; p <= b; p++) indices.push(p - 1);
    } else {
      const p = parseInt(seg, 10);
      if (p >= 1 && p <= totalPages) indices.push(p - 1);
    }
  }
  return indices.length > 0 ? indices : Array.from({ length: totalPages }, (_, i) => i);
}

export async function inspectPdfBuffer(buffer: ArrayBuffer): Promise<PdfInspectionReport> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pages = doc.getPages().map((page, idx) => {
    const { width, height } = page.getSize();
    return {
      index: idx + 1,
      widthPt: Math.round(width),
      heightPt: Math.round(height),
      rotation: page.getRotation().angle,
    };
  });
  return {
    pageCount: doc.getPageCount(),
    byteLength: buffer.byteLength,
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    producer: doc.getProducer() ?? '',
    creator: doc.getCreator() ?? '',
    pages,
  };
}

export async function mergePdfBuffers(buffers: ArrayBuffer[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) merged.addPage(page);
  }
  return merged.save({ useObjectStreams: true });
}

export async function extractOrReorderPdf(
  buffer: ArrayBuffer,
  pageRange = 'all',
  rotationDeg = 0,
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer);
  const out = await PDFDocument.create();
  const indices = parsePageIndices(pageRange, src.getPageCount());
  const copied = await out.copyPages(src, indices);
  for (const page of copied) {
    if (rotationDeg !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + rotationDeg) % 360));
    }
    out.addPage(page);
  }
  return out.save({ useObjectStreams: true });
}

export async function stripPdfMetadata(buffer: ArrayBuffer): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer);
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('newyear.date Local Studio');
  doc.setProducer('newyear.date Local Studio');
  return doc.save({ useObjectStreams: true });
}

export async function compressPdfBuffer(
  buffer: ArrayBuffer,
  stripMeta = true,
): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const compact = await PDFDocument.create();
  const copied = await compact.copyPages(src, src.getPageIndices());
  for (const page of copied) compact.addPage(page);
  if (!stripMeta) {
    if (src.getTitle()) compact.setTitle(src.getTitle()!);
  } else {
    compact.setCreator('newyear.date Compact');
    compact.setProducer('newyear.date Compact');
  }
  return compact.save({ useObjectStreams: true, addDefaultPage: false });
}

export async function redactPdfBuffer(
  buffer: ArrayBuffer,
  boxPct = { x: 0.1, y: 0.72, width: 0.8, height: 0.08 },
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: width * boxPct.x,
      y: height * boxPct.y,
      width: width * boxPct.width,
      height: height * boxPct.height,
      color: rgb(0, 0, 0),
    });
  }
  return doc.save({ useObjectStreams: true });
}

export async function addWatermarkToPdf(buffer: ArrayBuffer, text = 'CONFIDENTIAL'): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    page.drawText(text, {
      x: width * 0.18,
      y: height * 0.45,
      size: Math.min(48, width * 0.08),
      font,
      color: rgb(0.75, 0.25, 0.2),
      opacity: 0.25,
      rotate: degrees(35),
    });
  }
  return doc.save({ useObjectStreams: true });
}

export async function addPageNumbersToPdf(buffer: ArrayBuffer): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  pages.forEach((page, idx) => {
    const { width } = page.getSize();
    const label = `${idx + 1} / ${total}`;
    page.drawText(label, {
      x: width / 2 - label.length * 2.5,
      y: 22,
      size: 10,
      font,
      color: rgb(0.35, 0.35, 0.35),
    });
  });
  return doc.save({ useObjectStreams: true });
}

export async function imagesToPdf(
  entries: { buffer: ArrayBuffer; mime: string }[],
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const item of entries) {
    const image =
      item.mime.includes('png')
        ? await doc.embedPng(item.buffer)
        : await doc.embedJpg(item.buffer);
    const page = doc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  return doc.save({ useObjectStreams: true });
}

export async function createDocumentPdf(title: string, bodyText: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  let page = doc.addPage([595.28, 841.89]); // A4
  let y = 790;

  page.drawText(title.slice(0, 80), {
    x: 48,
    y,
    size: 18,
    font: bold,
    color: rgb(0.12, 0.11, 0.1),
  });
  y -= 28;

  const lines = bodyText.split(/\r?\n/);
  for (const rawLine of lines) {
    const chunks = rawLine.match(/.{1,82}/g) ?? [''];
    for (const chunk of chunks) {
      if (y < 54) {
        page = doc.addPage([595.28, 841.89]);
        y = 790;
      }
      page.drawText(chunk, {
        x: 48,
        y,
        size: 11,
        font: regular,
        color: rgb(0.18, 0.16, 0.15),
      });
      y -= 16;
    }
  }
  return doc.save({ useObjectStreams: true });
}

export interface PdfVisualPageSpec {
  sourceDocIndex: number;
  sourcePageIndex: number;
  extraRotation: number; // 0 | 90 | 180 | 270
}

export type PdfVisualOverlay =
  | {
      id: string;
      pageIdx: number;
      kind: 'signature' | 'image';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      pngDataUrl: string;
    }
  | {
      id: string;
      pageIdx: number;
      kind: 'text';
      xPct: number;
      yPct: number;
      text: string;
      fontSizePt: number;
      colorHex: string;
    }
  | {
      id: string;
      pageIdx: number;
      kind: 'highlight' | 'redact' | 'rect';
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      colorHex: string;
    }
  | {
      id: string;
      pageIdx: number;
      kind: 'draw';
      points: { xPct: number; yPct: number }[];
      colorHex: string;
      strokePt: number;
    };

function hexToPdfRgb(hex: string) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) / 255 || 0;
  const g = parseInt(full.slice(2, 4), 16) / 255 || 0;
  const b = parseInt(full.slice(4, 6), 16) / 255 || 0;
  return rgb(r, g, b);
}

/**
 * Exports an edited/signed/organized PDF directly in browser memory from visual page edits and overlays.
 */
export async function exportVisualEditedPdf(
  sourceBuffers: ArrayBuffer[],
  pageSpecs: PdfVisualPageSpec[],
  overlays: PdfVisualOverlay[],
  options: {
    watermarkText?: string;
    addPageNumbers?: boolean;
    stripMetadata?: boolean;
    formValues?: Record<string, string | boolean>;
    redactedPagePngs?: Record<number, Uint8Array>;
  } = {},
): Promise<Uint8Array> {
  const loadedDocs = await Promise.all(
    sourceBuffers.map((buf) => PDFDocument.load(buf, { ignoreEncryption: true })),
  );
  if (options.formValues && Object.keys(options.formValues).length > 0 && loadedDocs[0]) {
    try {
      const form = loadedDocs[0].getForm();
      for (const field of form.getFields()) {
        const val = options.formValues[field.getName()];
        if (val === undefined) continue;
        if (field instanceof PDFTextField && typeof val === 'string') {
          field.setText(val);
        } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
          if (val) field.check();
          else field.uncheck();
        } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
          field.select(val);
        }
      }
      form.flatten();
    } catch {
      // Proceed cleanly if source AcroForm uses custom widgets
    }
  }
  const out = await PDFDocument.create();
  if (options.stripMetadata) {
    out.setTitle('');
    out.setAuthor('');
    out.setSubject('');
    out.setCreator('newyear.date Studio');
    out.setProducer('newyear.date Studio');
  }
  const font = await out.embedFont(StandardFonts.Helvetica);
  const boldFont = await out.embedFont(StandardFonts.HelveticaBold);

  const imageCache = new Map<string, Awaited<ReturnType<typeof out.embedPng>>>();

  for (let outIdx = 0; outIdx < pageSpecs.length; outIdx++) {
    const spec = pageSpecs[outIdx];
    const srcDoc = loadedDocs[spec.sourceDocIndex];
    if (!srcDoc) continue;
    const redactedPng = options.redactedPagePngs?.[outIdx];
    let copiedPage;
    if (redactedPng) {
      const [refPage] = await out.copyPages(srcDoc, [spec.sourcePageIndex]);
      const origSize = refPage.getSize();
      const swapped = spec.extraRotation === 90 || spec.extraRotation === 270;
      const w = swapped ? origSize.height : origSize.width;
      const h = swapped ? origSize.width : origSize.height;
      copiedPage = out.addPage([w, h]);
      const embeddedPageImg = await out.embedPng(redactedPng);
      copiedPage.drawImage(embeddedPageImg, { x: 0, y: 0, width: w, height: h });
    } else {
      const [copied] = await out.copyPages(srcDoc, [spec.sourcePageIndex]);
      if (spec.extraRotation) {
        const curr = copied.getRotation().angle;
        copied.setRotation(degrees((curr + spec.extraRotation) % 360));
      }
      copiedPage = copied;
      out.addPage(copiedPage);
    }

    const { width, height } = copiedPage.getSize();
    const pageOverlays = overlays.filter((o) => o.pageIdx === outIdx);

    for (const ov of pageOverlays) {
      if (ov.kind === 'signature' || ov.kind === 'image') {
        let embedded = imageCache.get(ov.pngDataUrl);
        if (!embedded) {
          const res = await fetch(ov.pngDataUrl);
          const bytes = await res.arrayBuffer();
          embedded = ov.pngDataUrl.includes('image/jpeg') || ov.pngDataUrl.includes('image/jpg')
            ? await out.embedJpg(bytes)
            : await out.embedPng(bytes);
          imageCache.set(ov.pngDataUrl, embedded);
        }
        const drawW = Math.max(24, ov.wPct * width);
        const drawH = Math.max(16, ov.hPct * height);
        copiedPage.drawImage(embedded, {
          x: ov.xPct * width,
          y: height - ov.yPct * height - drawH,
          width: drawW,
          height: drawH,
        });
      } else if (ov.kind === 'text') {
        const size = Math.max(8, Math.min(48, ov.fontSizePt || 14));
        copiedPage.drawText(ov.text, {
          x: ov.xPct * width,
          y: Math.max(10, height - ov.yPct * height - size),
          size,
          font: boldFont,
          color: hexToPdfRgb(ov.colorHex || '#1D1D1F'),
        });
      } else if (ov.kind === 'highlight' || ov.kind === 'redact' || ov.kind === 'rect') {
        const rw = Math.max(12, ov.wPct * width);
        const rh = Math.max(10, ov.hPct * height);
        const rx = ov.xPct * width;
        const ry = height - ov.yPct * height - rh;
        if (ov.kind === 'highlight') {
          copiedPage.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            color: hexToPdfRgb(ov.colorHex || '#FACC15'),
            opacity: 0.35,
          });
        } else if (ov.kind === 'redact') {
          copiedPage.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            color: rgb(0, 0, 0),
          });
        } else {
          copiedPage.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            borderColor: hexToPdfRgb(ov.colorHex || '#B91C2B'),
            borderWidth: 2,
          });
        }
      } else if (ov.kind === 'draw' && ov.points.length >= 2) {
        const c = hexToPdfRgb(ov.colorHex || '#B91C2B');
        for (let i = 1; i < ov.points.length; i++) {
          const a = ov.points[i - 1];
          const b = ov.points[i];
          copiedPage.drawLine({
            start: { x: a.xPct * width, y: height - a.yPct * height },
            end: { x: b.xPct * width, y: height - b.yPct * height },
            thickness: ov.strokePt || 2,
            color: c,
          });
        }
      }
    }

    if (options.watermarkText && options.watermarkText.trim()) {
      copiedPage.drawText(options.watermarkText.trim(), {
        x: width * 0.16,
        y: height * 0.45,
        size: Math.min(48, width * 0.08),
        font: boldFont,
        color: rgb(0.73, 0.11, 0.17),
        opacity: 0.24,
        rotate: degrees(35),
      });
    }

    if (options.addPageNumbers) {
      const label = `${outIdx + 1} / ${pageSpecs.length}`;
      copiedPage.drawText(label, {
        x: width / 2 - label.length * 2.5,
        y: 22,
        size: 10,
        font,
        color: rgb(0.32, 0.32, 0.34),
      });
    }
  }

  return out.save({ useObjectStreams: true, addDefaultPage: false });
}

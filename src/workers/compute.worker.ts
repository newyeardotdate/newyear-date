import {
  createZipArchive,
  decryptFileVault,
  encryptFileVault,
  hashFileChecksums,
  listZipArchive,
} from '../engines/crypto-archive-engine';
import {
  createSocialCropPack,
  inspectImageBuffer,
  processImageBuffer,
  type ImageProcessOptions,
} from '../engines/image-engine';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  compressPdfBuffer,
  createDocumentPdf,
  extractOrReorderPdf,
  imagesToPdf,
  inspectPdfBuffer,
  mergePdfBuffers,
  redactPdfBuffer,
  stripPdfMetadata,
} from '../engines/pdf-engine';

export interface WorkerInputFile {
  name: string;
  mime: string;
  buffer: ArrayBuffer;
}

export interface ComputeRequest {
  id: string;
  toolId: string;
  files: WorkerInputFile[];
  params: Record<string, string | number | boolean>;
}

export interface ComputeResult {
  id: string;
  ok: boolean;
  outputName?: string;
  outputMime?: string;
  outputBuffer?: ArrayBuffer;
  reportText?: string;
  width?: number;
  height?: number;
  error?: string;
}

function replaceExt(name: string, nextExt: string): string {
  const base = name.replace(/\.[^.]+$/, '');
  return `${base}.${nextExt}`;
}

export async function executeComputeTask(req: ComputeRequest): Promise<ComputeResult> {
  const { id, toolId, files, params } = req;
  const first = files[0];

  try {
    // 1. PDF Operations
    if (toolId === 'pdf-merge') {
      if (files.length === 0) throw new Error('Load at least one PDF to merge.');
      const out = await mergePdfBuffers(files.map((f) => f.buffer));
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return { id, ok: true, outputName: 'merged-document.pdf', outputMime: 'application/pdf', outputBuffer: buf };
    }

    if (
      toolId === 'pdf-split' ||
      toolId === 'pdf-extract' ||
      toolId === 'pdf-extract-odd-even' ||
      toolId === 'pdf-reverse' ||
      toolId === 'pdf-rotate'
    ) {
      if (!first) throw new Error('Load a PDF file first.');
      const range =
        toolId === 'pdf-reverse'
          ? 'reverse'
          : toolId === 'pdf-extract-odd-even'
            ? String(params.parity || 'odd')
            : String(params.pageRange || 'all');
      const rotation = toolId === 'pdf-rotate' ? Number(params.rotation ?? 90) : 0;
      const out = await extractOrReorderPdf(first.buffer, range, rotation);
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: replaceExt(first.name, 'edited.pdf'),
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (toolId === 'pdf-compress' || toolId === 'pdf-target-size-shrink' || toolId === 'compress-pdf-under-200kb') {
      if (!first) throw new Error('Load a PDF file first.');
      const out = await compressPdfBuffer(first.buffer, true);
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: replaceExt(first.name, 'compact.pdf'),
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (toolId === 'pdf-redact') {
      if (!first) throw new Error('Load a PDF file first.');
      const out = await redactPdfBuffer(first.buffer);
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: replaceExt(first.name, 'redacted.pdf'),
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (toolId === 'pdf-remove-metadata') {
      if (!first) throw new Error('Load a PDF file first.');
      const out = await stripPdfMetadata(first.buffer);
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: replaceExt(first.name, 'clean.pdf'),
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (toolId === 'pdf-watermark') {
      if (!first) throw new Error('Load a PDF file first.');
      const out = await addWatermarkToPdf(first.buffer, String(params.watermarkText || 'CONFIDENTIAL'));
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: replaceExt(first.name, 'watermarked.pdf'),
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (toolId === 'pdf-page-numbers') {
      if (!first) throw new Error('Load a PDF file first.');
      const out = await addPageNumbersToPdf(first.buffer);
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: replaceExt(first.name, 'numbered.pdf'),
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (
      toolId === 'pdf-inspector' ||
      toolId === 'pdf-page-counter' ||
      toolId === 'pdf-page-dimensions' ||
      toolId === 'pdf-structure'
    ) {
      if (!first) throw new Error('Load a PDF file first.');
      const info = await inspectPdfBuffer(first.buffer);
      const dims = info.pages.slice(0, 6).map((p) => `Page ${p.index}: ${p.widthPt} × ${p.heightPt} pt (${p.rotation}°)`).join('\n');
      return {
        id,
        ok: true,
        reportText: `Document: ${first.name}\nPages: ${info.pageCount}\nFile Size: ${(info.byteLength / 1024).toFixed(1)} KB\nTitle: ${info.title || 'None'}\nCreator: ${info.creator || 'Not set'}\n\n${dims}`,
      };
    }

    if (toolId === 'images-to-pdf') {
      if (files.length === 0) throw new Error('Load one or more PNG/JPG images first.');
      const out = await imagesToPdf(files.map((f) => ({ buffer: f.buffer, mime: f.mime })));
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return { id, ok: true, outputName: 'images-bundle.pdf', outputMime: 'application/pdf', outputBuffer: buf };
    }

    if (
      toolId === 'text-to-pdf' ||
      toolId === 'invoice-generator' ||
      toolId === 'receipt-generator' ||
      toolId === 'quote-generator' ||
      toolId === 'bill-generator' ||
      toolId === 'markdown-to-pdf' ||
      toolId === 'html-to-pdf' ||
      toolId === 'expense-report' ||
      toolId === 'packing-slip' ||
      toolId === 'purchase-order' ||
      toolId === 'proforma-invoice' ||
      toolId === 'credit-note'
    ) {
      const defaultHeading =
        toolId === 'invoice-generator'
          ? 'INVOICE #1001'
          : toolId === 'receipt-generator'
            ? 'PAYMENT RECEIPT'
            : toolId === 'quote-generator'
              ? 'PRICE QUOTE'
              : 'newyear.date Document';
      const title = String(params.title || defaultHeading);
      const body = String(params.body || 'Generated locally inside your browser with zero uploads.');
      const out = await createDocumentPdf(title, body);
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      const outName =
        toolId === 'invoice-generator'
          ? 'invoice-1001.pdf'
          : toolId === 'receipt-generator'
            ? 'receipt.pdf'
            : toolId === 'quote-generator'
              ? 'quote.pdf'
              : 'document.pdf';
      return {
        id,
        ok: true,
        outputName: outName,
        outputMime: 'application/pdf',
        outputBuffer: buf,
      };
    }

    if (toolId === 'webgpu-bg-remover' || toolId === 'remove-background' || toolId === 'remove-white-background') {
      if (!first) throw new Error('Load an image first.');
      if (typeof createImageBitmap !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
        const bmp = await createImageBitmap(new Blob([first.buffer], { type: first.mime || 'image/png' }));
        const canvas = new OffscreenCanvas(bmp.width, bmp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('2D canvas unavailable.');
        ctx.drawImage(bmp, 0, 0);
        bmp.close();
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = img.data;
        const bgR = data[0];
        const bgG = data[1];
        const bgB = data[2];
        const threshold = 42;
        for (let i = 0; i < data.length; i += 4) {
          const dist =
            Math.abs(data[i] - bgR) + Math.abs(data[i + 1] - bgG) + Math.abs(data[i + 2] - bgB);
          const isNearWhite = data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
          if (dist < threshold * 2.2 || isNearWhite) {
            data[i + 3] = 0;
          }
        }
        ctx.putImageData(img, 0, 0);
        const outBlob = await canvas.convertToBlob({ type: 'image/png' });
        return {
          id,
          ok: true,
          outputName: replaceExt(first.name, 'transparent.png'),
          outputMime: 'image/png',
          outputBuffer: await outBlob.arrayBuffer(),
          width: canvas.width,
          height: canvas.height,
        };
      }
      throw new Error('Image cutout requires OffscreenCanvas support.');
    }

    // 2. Image Operations (Single + Batch ZIP)
    if (
      toolId === 'image-compress' ||
      toolId === 'image-convert' ||
      toolId === 'image-resize' ||
      toolId === 'image-rotate' ||
      toolId === 'image-flip' ||
      toolId === 'image-optimizer' ||
      toolId === 'remove-metadata' ||
      toolId === 'exif-remover' ||
      toolId === 'grayscale-image' ||
      toolId === 'sepia-filter' ||
      toolId === 'invert-image' ||
      toolId === 'blur-image' ||
      toolId === 'jpg-to-png' ||
      toolId === 'png-to-jpg' ||
      toolId === 'jpg-to-webp' ||
      toolId === 'png-to-webp' ||
      toolId === 'webp-to-jpg' ||
      toolId === 'webp-to-png' ||
      toolId === 'heic-to-jpg' ||
      toolId === 'heic-avif-codec-suite' ||
      toolId === 'batch-images' ||
      toolId === 'batch-resize' ||
      toolId === 'batch-convert' ||
      toolId === 'batch-compress' ||
      toolId === 'recipe-web-ready-image-pack'
    ) {
      if (files.length === 0) throw new Error('Load at least one image first.');

      let targetFormat: ImageProcessOptions['targetFormat'] = 'webp';
      if (toolId.endsWith('-to-png')) targetFormat = 'png';
      else if (toolId.endsWith('-to-jpg') || toolId === 'heic-to-jpg') targetFormat = 'jpeg';
      else if (params.format === 'jpeg' || params.format === 'png' || params.format === 'webp') {
        targetFormat = params.format;
      }

      const filter: ImageProcessOptions['filter'] =
        toolId === 'grayscale-image'
          ? 'grayscale'
          : toolId === 'sepia-filter'
            ? 'sepia'
            : toolId === 'invert-image'
              ? 'invert'
              : toolId === 'blur-image'
                ? 'blur'
                : 'none';

      const opts: ImageProcessOptions = {
        targetFormat,
        quality: Number(params.quality ?? 82) / 100,
        maxWidth: params.maxWidth ? Number(params.maxWidth) : toolId === 'recipe-web-ready-image-pack' ? 1920 : undefined,
        rotateDeg: (Number(params.rotateDeg ?? 0) as 0 | 90 | 180 | 270) || 0,
        flipHorizontal: Boolean(params.flipHorizontal),
        filter,
      };

      if (files.length === 1) {
        const res = await processImageBuffer(first.buffer, first.mime, opts);
        return {
          id,
          ok: true,
          outputName: replaceExt(first.name, res.extension),
          outputMime: res.mime,
          outputBuffer: res.buffer,
          width: res.width,
          height: res.height,
        };
      }

      const zipEntries: { name: string; data: Uint8Array }[] = [];
      for (const file of files) {
        const res = await processImageBuffer(file.buffer, file.mime, opts);
        zipEntries.push({
          name: replaceExt(file.name, res.extension),
          data: new Uint8Array(res.buffer),
        });
      }
      const zipped = createZipArchive(zipEntries);
      const buf = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: `forge-batch-${files.length}-images.zip`,
        outputMime: 'application/zip',
        outputBuffer: buf,
      };
    }

    if (toolId === 'batch-crop' || toolId === 'social-image-resizer' || toolId === 'recipe-social-photo-pack') {
      if (!first) throw new Error('Load an image first.');
      const crops = await createSocialCropPack(first.buffer, first.mime);
      const zipped = createZipArchive(crops);
      const buf = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: 'social-crop-pack.zip',
        outputMime: 'application/zip',
        outputBuffer: buf,
      };
    }

    if (toolId === 'image-metadata' || toolId === 'image-dimensions' || toolId === 'exif-viewer') {
      if (!first) throw new Error('Load an image first.');
      const info = await inspectImageBuffer(first.buffer, first.mime);
      return {
        id,
        ok: true,
        reportText: `Image: ${first.name}\nDimensions: ${info.width} × ${info.height} px (${info.megapixels} MP)\nAspect Ratio: ${info.aspectRatio}\nFile Size: ${(info.byteLength / 1024).toFixed(1)} KB\nEXIF Camera Metadata Present: ${info.hasExifApp1Segment ? 'Yes (strip before sharing)' : 'Clean (none detected)'}`,
      };
    }

    // 3. Crypto Vault, Hashes & ZIP Archives
    if (toolId === 'encrypt-file') {
      if (!first) throw new Error('Load a file to encrypt.');
      const out = await encryptFileVault(first.buffer, String(params.password || ''));
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: `${first.name}.forgevault`,
        outputMime: 'application/octet-stream',
        outputBuffer: buf,
      };
    }

    if (toolId === 'decrypt-file') {
      if (!first) throw new Error('Load a .forgevault file to decrypt.');
      const out = await decryptFileVault(first.buffer, String(params.password || ''));
      const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
      return {
        id,
        ok: true,
        outputName: first.name.replace(/\.forgevault$/i, '') || 'decrypted-file',
        outputMime: 'application/octet-stream',
        outputBuffer: buf,
      };
    }

    if (toolId === 'file-hash') {
      if (!first) throw new Error('Load any file to compute checksums.');
      const hashes = await hashFileChecksums(first.buffer);
      return { id, ok: true, reportText: JSON.stringify(hashes, null, 2) };
    }

    if (toolId === 'zip-create' || toolId === 'batch-rename') {
      if (files.length === 0) throw new Error('Load files to bundle into a ZIP.');
      const zipped = createZipArchive(
        files.map((f, idx) => ({
          name: toolId === 'batch-rename' ? `file-${idx + 1}-${f.name}` : f.name,
          data: new Uint8Array(f.buffer),
        })),
      );
      const buf = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
      return { id, ok: true, outputName: 'forge-archive.zip', outputMime: 'application/zip', outputBuffer: buf };
    }

    if (toolId === 'zip-browser' || toolId === 'zip-tool') {
      if (!first) throw new Error('Load a ZIP archive first.');
      const entries = listZipArchive(first.buffer);
      return { id, ok: true, reportText: JSON.stringify(entries, null, 2) };
    }

    if (first) {
      const info = await hashFileChecksums(first.buffer);
      return {
        id,
        ok: true,
        reportText: `File Verified Locally: ${first.name}\nType: ${first.mime || 'Unknown'}\nSize: ${(first.buffer.byteLength / 1024).toFixed(1)} KB\nSHA-256 Checksum: ${info.sha256}`,
      };
    }
    throw new Error(`Load a file or enter input to run "${toolId}".`);
  } catch (err) {
    return {
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker task failed.',
    };
  }
}

// Worker listener when instantiated as a Web Worker
if (typeof self !== 'undefined' && typeof (self as unknown as Worker).postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = async (event: MessageEvent<ComputeRequest>) => {
    const result = await executeComputeTask(event.data);
    const transfer: Transferable[] = result.outputBuffer ? [result.outputBuffer] : [];
    (self as unknown as Worker).postMessage(result, transfer);
  };
}

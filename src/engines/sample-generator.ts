/**
 * Generates clean in-memory sample files for beginners to test tools safely.
 */
export async function createSampleFileForKind(
  kind: 'pdf' | 'image' | 'csv' | 'json',
): Promise<File> {
  if (kind === 'pdf') {
    const { createDocumentPdf } = await import('@/engines/pdf-engine');
    const pdfBytes = await createDocumentPdf(
      'newyear.date Sample Document',
      [
        'This sample PDF was generated 100% locally inside your browser.',
        'You can merge it, split pages, rotate pages, add watermarks, or scrub metadata.',
        '',
        'Line Item 1: Zero-Upload Privacy Core — $0.00',
        'Line Item 2: Local Web Worker Execution — Active',
        'Line Item 3: Instant Offline Download — Ready',
      ].join('\n'),
    );
    return new File([pdfBytes as Uint8Array<ArrayBuffer>], 'sample-document.pdf', {
      type: 'application/pdf',
    });
  }

  if (kind === 'image') {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 640, 420);
      grad.addColorStop(0, '#2b221a');
      grad.addColorStop(0.55, '#a9471a');
      grad.addColorStop(1, '#e8b85c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 640, 420);
      ctx.fillStyle = 'rgba(246, 241, 233, 0.92)';
      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillText('newyear.date Sample Photo', 46, 195);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = 'rgba(246, 241, 233, 0.78)';
      ctx.fillText('640 x 420 · Generated locally for safe testing', 46, 232);
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Sample PNG failed'))), 'image/png'),
    );
    return new File([blob], 'sample-photo.png', { type: 'image/png' });
  }

  if (kind === 'csv') {
    const csv = [
      'id,item,category,price_usd,status',
      '1,PDF Compressor,Documents,0,Ready',
      '2,HEIC Converter,Images,0,Ready',
      '3,CSV Cleaner,Data,0,Ready',
      '3,CSV Cleaner,Data,0,Ready',
      '4,QR Generator,Utilities,0,Ready',
    ].join('\n');
    return new File([csv], 'sample-data.csv', { type: 'text/csv' });
  }

  const json = JSON.stringify(
    {
      workspace: 'newyear.date',
      privacy: '100% local browser execution',
      toolsCount: 609,
      folders: ['Daily PDFs', 'Photo & Social Prep', 'Dev & Data Kit'],
    },
    null,
    2,
  );
  return new File([json], 'sample-config.json', { type: 'application/json' });
}

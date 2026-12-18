import { unzipSync, zipSync } from 'fflate';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

const MAX_OOXML_UNZIP_BYTES = 40 * 1024 * 1024;

function safeUnzipOoxml(buffer: ArrayBuffer): Record<string, Uint8Array> {
  let total = 0;
  return unzipSync(new Uint8Array(buffer), {
    filter: (file) => {
      total += file.originalSize;
      return file.originalSize <= 25 * 1024 * 1024 && total <= MAX_OOXML_UNZIP_BYTES;
    },
  });
}

/**
 * Extracts readable paragraph text from a Microsoft Word (.docx) binary strictly in browser RAM.
 */
export function extractDocxText(buffer: ArrayBuffer): string {
  const files = safeUnzipOoxml(buffer);
  const docBytes = files['word/document.xml'];
  if (!docBytes) throw new Error('No word/document.xml found inside this .docx archive.');
  const xml = new TextDecoder('utf-8').decode(docBytes);

  const paragraphs: string[] = [];
  const pMatches = xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi);
  for (const pm of pMatches) {
    const tMatches = [...pm[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gi)];
    const line = tMatches.map((tm) => unescapeXml(tm[1])).join('');
    if (line.trim()) paragraphs.push(line);
  }
  return paragraphs.join('\n\n');
}

/**
 * Builds a valid Microsoft Word (.docx) OpenXML package strictly locally using fflate.
 */
export function buildDocxBytes(title: string, bodyText: string): Uint8Array {
  const enc = new TextEncoder();
  const paragraphs = [title.trim(), ...bodyText.split(/\r?\n/)].filter(Boolean);
  const pXml = paragraphs
    .map((line, idx) => {
      const bold = idx === 0 ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : '<w:rPr><w:sz w:val="22"/></w:rPr>';
      return `<w:p><w:r>${bold}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
    })
    .join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${pXml}<w:sectPr/></w:body>
</w:document>`;

  return zipSync({
    '[Content_Types].xml': enc.encode(contentTypes),
    '_rels/.rels': enc.encode(rootRels),
    'word/document.xml': enc.encode(docXml),
  });
}

function colLettersToIdx(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

/**
 * Extracts worksheet cells from an Excel (.xlsx) workbook into clean CSV rows locally.
 */
export function extractXlsxAsCsv(buffer: ArrayBuffer): string {
  const files = safeUnzipOoxml(buffer);
  const dec = new TextDecoder('utf-8');

  const sharedStrings: string[] = [];
  if (files['xl/sharedStrings.xml']) {
    const ssXml = dec.decode(files['xl/sharedStrings.xml']);
    for (const si of ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)) {
      const parts = [...si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)].map((m) => unescapeXml(m[1]));
      sharedStrings.push(parts.join(''));
    }
  }

  const sheetEntry =
    files['xl/worksheets/sheet1.xml'] ??
    Object.entries(files).find(([name]) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))?.[1];
  if (!sheetEntry) throw new Error('No worksheet XML found inside this .xlsx archive.');

  const sheetXml = dec.decode(sheetEntry);
  const rows: string[] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
    const cells: string[] = [];
    for (const cMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
      const attrs = cMatch[1];
      const inner = cMatch[2];
      const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const cIdx = refMatch ? colLettersToIdx(refMatch[1]) : cells.length;
      while (cells.length <= cIdx) cells.push('');

      const t = typeMatch?.[1] || '';
      const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
      const inlineMatch = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/i);
      let val = '';
      if (t === 's' && vMatch) {
        val = sharedStrings[Number(vMatch[1])] ?? '';
      } else if (t === 'inlineStr' && inlineMatch) {
        val = unescapeXml(inlineMatch[1]);
      } else if (vMatch) {
        val = unescapeXml(vMatch[1]);
      }
      const needsQuote = val.includes(',') || val.includes('"') || val.includes('\n');
      cells[cIdx] = needsQuote ? `"${val.replace(/"/g, '""')}"` : val;
    }
    if (cells.some((c) => c !== '')) rows.push(cells.join(','));
  }

  return rows.join('\n');
}

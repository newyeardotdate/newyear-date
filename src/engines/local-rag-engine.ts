import { smartSearchForBeginners } from '@/registry/problem-matcher';
import { TOOLS_MANIFEST, type ToolManifest } from '@/registry/tools.manifest';

export interface LocalRagDocument {
  id: string;
  name: string;
  text: string;
}

export interface RagChunk {
  id: string;
  docName: string;
  index: number;
  text: string;
  tokens: string[];
}

export interface RagResponse {
  answer: string;
  citations: { docName: string; index: number; excerpt: string; score: number }[];
  suggestedTools: ToolManifest[];
  chainPlan?: string[];
  stats: {
    indexedChunks: number;
    indexedTools: number;
    latencyMs: number;
    outboundBytes: 0;
  };
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to',
  'for', 'of', 'with', 'by', 'from', 'as', 'it', 'this', 'that', 'my', 'your', 'can', 'how',
  'what', 'which', 'do', 'does', 'i', 'me', 'we', 'you', 'please', 'help', 'want', 'make',
]);

export function tokenizeRag(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w))
    .map((w) => (w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, '') : w));
}

export function chunkDocumentText(doc: LocalRagDocument, chunkSize = 260, overlap = 50): RagChunk[] {
  const clean = doc.text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks: RagChunk[] = [];
  let pos = 0;
  let idx = 1;
  while (pos < clean.length && idx <= 80) {
    const slice = clean.slice(pos, pos + chunkSize).trim();
    if (slice.length > 0) {
      chunks.push({
        id: `${doc.id}#${idx}`,
        docName: doc.name,
        index: idx,
        text: slice,
        tokens: tokenizeRag(slice),
      });
    }
    if (pos + chunkSize >= clean.length) break;
    pos += Math.max(80, chunkSize - overlap);
    idx += 1;
  }
  return chunks;
}

/**
 * Reads readable text from dropped files locally for Offline RAG indexing.
 * Works on plain text/JSON/CSV/YAML/Markdown and extracts ASCII/PDF literal text runs from PDFs.
 */
export async function extractReadableTextFromFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  const maxSlice = file.slice(0, 512 * 1024);
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.json') ||
    lower.endsWith('.yaml') ||
    lower.endsWith('.yml') ||
    lower.endsWith('.xml') ||
    lower.endsWith('.html') ||
    lower.endsWith('.svg') ||
    file.type.startsWith('text/') ||
    file.type.includes('json')
  ) {
    return await maxSlice.text();
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const buf = await maxSlice.arrayBuffer();
    const raw = new TextDecoder('latin1').decode(new Uint8Array(buf));
    const matches = raw.match(/\(([^()\\]{3,120})\)/g) ?? [];
    const cleaned = matches
      .map((m) => m.slice(1, -1).replace(/[^\x20-\x7E]/g, ' ').trim())
      .filter((s) => /[a-zA-Z]{2,}/.test(s));
    return cleaned.join(' ');
  }

  return `${file.name} (${file.type || 'binary file'}, ${file.size} bytes)`;
}

function scoreTokensBm25(queryTokens: string[], docTokens: string[], idfMap: Map<string, number>): number {
  if (queryTokens.length === 0 || docTokens.length === 0) return 0;
  const freq = new Map<string, number>();
  for (const t of docTokens) freq.set(t, (freq.get(t) ?? 0) + 1);
  let score = 0;
  const avgLen = 32;
  const k1 = 1.4;
  const b = 0.75;
  for (const qt of queryTokens) {
    const tf = freq.get(qt) ?? 0;
    if (tf === 0) continue;
    const idf = idfMap.get(qt) ?? 1.2;
    score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docTokens.length / avgLen))));
  }
  return score;
}

function inferPipelineChain(query: string): string[] | undefined {
  const q = query.toLowerCase();
  if ((q.includes('iphone') || q.includes('photo') || q.includes('image')) && (q.includes('gps') || q.includes('exif') || q.includes('small') || q.includes('clean'))) {
    return ['heic-to-jpg', 'remove-metadata', 'image-compress'];
  }
  if (q.includes('pdf') && (q.includes('clean') || q.includes('number') || q.includes('shrink') || q.includes('resume'))) {
    return ['pdf-remove-metadata', 'pdf-compress'];
  }
  if (q.includes('csv') && (q.includes('json') || q.includes('clean'))) {
    return ['csv-cleaner', 'csv-to-json'];
  }
  return undefined;
}

/**
 * Purely local browser RAG retrieval + extractive synthesis (zero APIs, zero AI coins).
 */
export function queryOfflineRag(
  query: string,
  documents: LocalRagDocument[],
): RagResponse {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cleanQuery = query.trim();
  const queryTokens = tokenizeRag(cleanQuery);

  // Build chunks from loaded workspace documents
  const chunks = documents.flatMap((doc) => chunkDocumentText(doc));

  // Build corpus IDF across chunks + tool catalog
  const docFreq = new Map<string, number>();
  for (const ch of chunks) {
    for (const tok of new Set(ch.tokens)) {
      docFreq.set(tok, (docFreq.get(tok) ?? 0) + 1);
    }
  }
  const N = Math.max(1, chunks.length);
  const idfMap = new Map<string, number>();
  for (const [tok, df] of docFreq.entries()) {
    idfMap.set(tok, Math.log(1 + (N - df + 0.5) / (df + 0.5)));
  }

  // Retrieve top document passages
  const extractiveIntent = /summar|overview|what is|read|key|extract|email|mail|link|url|find|search/i.test(
    cleanQuery,
  );
  const scoredChunks = chunks
    .map((ch) => ({
      chunk: ch,
      score: scoreTokensBm25(queryTokens, ch.tokens, idfMap),
    }))
    .filter((x) => x.score > 0 || (chunks.length > 0 && extractiveIntent))
    .sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index)
    .slice(0, 3);

  const suggestedTools = cleanQuery
    ? smartSearchForBeginners(cleanQuery).slice(0, 4)
    : TOOLS_MANIFEST.slice(0, 4);
  const chainPlan = inferPipelineChain(cleanQuery);

  const citations = scoredChunks.map((s) => ({
    docName: s.chunk.docName,
    index: s.chunk.index,
    excerpt: s.chunk.text,
    score: Number(s.score.toFixed(2)),
  }));

  let answer = '';
  if (citations.length > 0) {
    const allText = documents.map((d) => d.text).join('\n');
    const emails = allText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
    const urls = allText.match(/https?:\/\/[^\s)]+/g) ?? [];
    const wantsEmails = /email|contact|mail/i.test(cleanQuery);
    const wantsSummary = /summar|tldr|what|about|key|explain/i.test(cleanQuery);

    if (wantsEmails && emails.length > 0) {
      answer = `Found ${emails.length} email(s) locally in your file(s): ${Array.from(new Set(emails)).slice(0, 6).join(', ')}.`;
    } else if (/link|url|website/i.test(cleanQuery) && urls.length > 0) {
      answer = `Found ${urls.length} link(s) locally: ${Array.from(new Set(urls)).slice(0, 4).join(', ')}.`;
    } else if (wantsSummary) {
      const lead = citations.map((c) => c.excerpt).join(' … ');
      answer = `Local summary across ${documents.length} file(s): "${lead.slice(0, 260)}${lead.length > 260 ? '…' : ''}"`;
    } else {
      answer = `Matched ${citations.length} passage(s) locally from ${citations[0].docName}: "${citations[0].excerpt}"`;
    }
  } else if (suggestedTools.length > 0) {
    const top = suggestedTools[0];
    answer = `Best local match: **${top.name}** — ${top.tagline}. ${
      chainPlan
        ? `Want me to wire a ${chainPlan.length}-step workflow for this right now?`
        : 'Tap below to launch it immediately on your device.'
    }`;
  } else {
    answer = `Drop a PDF, CSV, JSON, or text note in the canvas and ask me to search, summarize, or route you to any of the ${TOOLS_MANIFEST.length} free tools.`;
  }

  const elapsed = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));

  return {
    answer,
    citations,
    suggestedTools,
    chainPlan,
    stats: {
      indexedChunks: chunks.length,
      indexedTools: TOOLS_MANIFEST.length,
      latencyMs: elapsed,
      outboundBytes: 0,
    },
  };
}

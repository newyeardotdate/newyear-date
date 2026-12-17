import MiniSearch from 'minisearch';
import { buildKnowledgeCards, type KnowledgeCard } from '../knowledge/build-index';

export interface RagWorkerRequest {
  id: string;
  type: 'init' | 'enableEmbeddings' | 'search';
  query?: string;
  topK?: number;
  droppedExtensions?: string[];
}

export interface RagSearchHit {
  card: KnowledgeCard;
  keywordScore: number;
  vectorScore: number;
  hybridScore: number;
}

const DB_NAME = 'forge-ai-vectors-v1';
const STORE_NAME = 'card_vectors';
const EMBED_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';

let cards: KnowledgeCard[] = [];
let miniSearch: MiniSearch<KnowledgeCard> | null = null;
let vectorMap = new Map<string, Float32Array>();
let extractor: ((input: string | string[], opts?: Record<string, unknown>) => Promise<{ data: Float32Array; dims: number[] }>) | null = null;
let embeddingsEnabled = false;

function openVectorDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function loadCachedVectors(): Promise<Map<string, Float32Array>> {
  const db = await openVectorDb();
  if (!db) return new Map();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const out = new Map<string, Float32Array>();
        for (const row of (req.result || []) as { id: string; modelId: string; vector: number[] }[]) {
          if (row.modelId === EMBED_MODEL_ID && Array.isArray(row.vector)) {
            out.set(row.id, Float32Array.from(row.vector));
          }
        }
        resolve(out);
      };
      req.onerror = () => resolve(new Map());
    } catch {
      resolve(new Map());
    }
  });
}

async function saveVectorBatch(entries: { id: string; vector: Float32Array }[]): Promise<void> {
  const db = await openVectorDb();
  if (!db || entries.length === 0) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const entry of entries) {
        store.put({
          id: entry.id,
          modelId: EMBED_MODEL_ID,
          vector: Array.from(entry.vector),
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function cosineSim(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

async function ensureInitialized(): Promise<void> {
  if (miniSearch && cards.length > 0) return;
  const built = await buildKnowledgeCards();
  cards = built.cards;

  miniSearch = new MiniSearch<KnowledgeCard>({
    fields: ['title', 'triggers', 'category', 'content', 'toolSlug'],
    storeFields: ['id'],
    extractField: (doc, fieldName) => {
      if (fieldName === 'triggers') return doc.triggers.join(' ');
      return String((doc as unknown as Record<string, unknown>)[fieldName] ?? '');
    },
    searchOptions: {
      boost: { triggers: 3, title: 2.5, toolSlug: 2, category: 1.4, content: 1 },
      fuzzy: 0.2,
      prefix: true,
    },
  });
  miniSearch.addAll(cards);
  vectorMap = await loadCachedVectors();
}

async function enableNeuralEmbeddings(postProgress: (payload: Record<string, unknown>) => void): Promise<void> {
  await ensureInitialized();
  if (!extractor) {
    postProgress({ status: 'loading', text: `Loading ${EMBED_MODEL_ID} (q8)...` });
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    const onnxWasm = (transformers.env.backends as { onnx?: { wasm?: { wasmPaths?: string } } })?.onnx?.wasm;
    if (onnxWasm) {
      const customBase = (import.meta as unknown as { env?: { PUBLIC_R2_MODELS_URL?: string } })?.env?.PUBLIC_R2_MODELS_URL;
      onnxWasm.wasmPaths = customBase
        ? `${customBase.replace(/\/$/, '')}/onnx/`
        : 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/';
    }
    const pipe = await transformers.pipeline('feature-extraction', EMBED_MODEL_ID, {
      dtype: 'q8',
      progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
        if (typeof info?.progress === 'number') {
          postProgress({
            status: 'downloading',
            progress: Math.round(info.progress) / 100,
            text: `Caching ${info.file || EMBED_MODEL_ID} (${Math.round(info.progress)}%)`,
          });
        }
      },
    });
    extractor = pipe as unknown as typeof extractor;
  }

  embeddingsEnabled = true;

  // Compute missing card vectors cleanly in small batches & persist in IndexedDB
  const missing = cards.filter((c) => !vectorMap.has(c.id));
  const batchSize = 24;
  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    const out = await extractor!(
      batch.map((c) => `${c.title}. ${c.content}`),
      { pooling: 'mean', normalize: true },
    );
    const dim = out.dims[out.dims.length - 1] || 384;
    const toPersist: { id: string; vector: Float32Array }[] = [];
    for (let j = 0; j < batch.length; j++) {
      const vec = out.data.slice(j * dim, (j + 1) * dim);
      vectorMap.set(batch[j].id, vec);
      toPersist.push({ id: batch[j].id, vector: vec });
    }
    await saveVectorBatch(toPersist);
    postProgress({
      status: 'indexing',
      progress: Math.min(1, (i + batch.length) / Math.max(1, missing.length)),
      text: `Indexed ${Math.min(i + batch.length, missing.length)}/${missing.length} tool vectors in IndexedDB`,
    });
  }
}

export async function runHybridRagSearch(
  query: string,
  topK = 5,
  droppedExtensions: string[] = [],
): Promise<{ hits: RagSearchHit[]; mode: 'hybrid-vector' | 'bm25-minisearch'; latencyMs: number }> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  await ensureInitialized();

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const rawKeywordResults = query.trim() && miniSearch
    ? miniSearch.search(query, { combineWith: 'OR' }).slice(0, 28)
    : [];

  const maxKw = rawKeywordResults[0]?.score || 1;
  const candidateIds = new Set<string>(rawKeywordResults.map((r) => String(r.id)));

  // Extension boost so dropped .pdf / .heic / .csv triggers surface exact handlers
  const lowerExts = droppedExtensions.map((e) => e.toLowerCase());
  if (lowerExts.length > 0) {
    for (const c of cards) {
      if (lowerExts.some((ext) => c.triggers.includes(ext))) {
        candidateIds.add(c.id);
        if (candidateIds.size >= 48) break;
      }
    }
  }

  let queryVec: Float32Array | null = null;
  if (embeddingsEnabled && extractor && query.trim()) {
    const out = await extractor(query, { pooling: 'mean', normalize: true });
    queryVec = out.data;
    // Also score top vectors globally if semantic query missed exact keywords
    if (vectorMap.size > 0) {
      for (const [id, vec] of vectorMap.entries()) {
        if (cosineSim(queryVec, vec) > 0.36) candidateIds.add(id);
      }
    }
  }

  const hits: RagSearchHit[] = [];
  for (const cid of candidateIds) {
    const card = cardById.get(cid);
    if (!card) continue;
    const kwEntry = rawKeywordResults.find((r) => String(r.id) === cid);
    const kwNorm = kwEntry ? kwEntry.score / maxKw : 0;
    const extBonus = lowerExts.some((ext) => card.triggers.includes(ext)) ? 0.12 : 0;
    const vec = queryVec ? vectorMap.get(cid) : undefined;
    const vecSim = queryVec && vec ? Math.max(0, cosineSim(queryVec, vec)) : 0;
    const hybrid = queryVec ? 0.45 * kwNorm + 0.55 * vecSim + extBonus : kwNorm + extBonus;
    hits.push({
      card,
      keywordScore: Number(kwNorm.toFixed(3)),
      vectorScore: Number(vecSim.toFixed(3)),
      hybridScore: Number(hybrid.toFixed(3)),
    });
  }

  hits.sort((a, b) => b.hybridScore - a.hybridScore);
  return {
    hits: hits.slice(0, topK),
    mode: queryVec ? 'hybrid-vector' : 'bm25-minisearch',
    latencyMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
  };
}

if (typeof self !== 'undefined' && typeof (self as unknown as Worker).postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = async (event: MessageEvent<RagWorkerRequest>) => {
    const msg = event.data;
    try {
      if (msg.type === 'init') {
        await ensureInitialized();
        self.postMessage({
          id: msg.id,
          ok: true,
          cardCount: cards.length,
          cachedVectors: vectorMap.size,
        });
      } else if (msg.type === 'enableEmbeddings') {
        await enableNeuralEmbeddings((payload) => {
          self.postMessage({ id: msg.id, type: 'progress', ...payload });
        });
        self.postMessage({
          id: msg.id,
          ok: true,
          cardCount: cards.length,
          cachedVectors: vectorMap.size,
        });
      } else if (msg.type === 'search') {
        const res = await runHybridRagSearch(
          msg.query || '',
          msg.topK ?? 5,
          msg.droppedExtensions ?? [],
        );
        self.postMessage({ id: msg.id, ok: true, ...res });
      }
    } catch (err) {
      self.postMessage({
        id: msg.id,
        ok: false,
        error: err instanceof Error ? err.message : 'RAG worker error',
      });
    }
  };
}

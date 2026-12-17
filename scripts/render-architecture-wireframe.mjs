import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../public/architecture-wireframe-a-z.png');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1920px;
    height: 1180px;
    background: #0d0e11;
    color: #f5f5f7;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    padding: 36px 40px;
    background-image:
      linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px);
    background-size: 32px 32px;
  }
  .frame {
    width: 100%;
    height: 100%;
    border: 1.5px solid rgba(255,255,255,0.16);
    border-radius: 20px;
    padding: 28px 32px;
    background: rgba(18, 19, 23, 0.92);
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px dashed rgba(255,255,255,0.18);
    padding-bottom: 16px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .dot-crimson {
    width: 14px;
    height: 14px;
    border-radius: 4px;
    background: linear-gradient(135deg, #f25f6c, #b91c2b);
  }
  .h1 {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .sub {
    font-size: 13px;
    color: #a1a1aa;
    margin-top: 2px;
  }
  .badges {
    display: flex;
    gap: 10px;
    font-family: Consolas, 'Courier New', monospace;
    font-size: 12px;
  }
  .badge {
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.2);
    background: rgba(255,255,255,0.04);
  }
  .badge-crimson {
    border-color: rgba(242, 95, 108, 0.55);
    background: rgba(185, 28, 43, 0.16);
    color: #ff9ca5;
    font-weight: 700;
  }
  .pipeline-row {
    display: grid;
    grid-template-columns: 330px 44px 370px 44px 410px 44px 1fr;
    align-items: stretch;
    gap: 0;
    flex: 1;
  }
  .col {
    border: 1.5px dashed rgba(255,255,255,0.2);
    border-radius: 16px;
    padding: 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    background: rgba(255,255,255,0.02);
  }
  .col-highlight {
    border-color: rgba(242, 95, 108, 0.55);
    background: rgba(185, 28, 43, 0.05);
  }
  .col-tag {
    font-family: Consolas, monospace;
    font-size: 11px;
    color: #f25f6c;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 700;
  }
  .col-title {
    font-size: 17px;
    font-weight: 800;
    border-bottom: 1px solid rgba(255,255,255,0.1);
    padding-bottom: 8px;
  }
  .box {
    border: 1px solid rgba(255,255,255,0.16);
    border-radius: 10px;
    padding: 11px 13px;
    background: #16181e;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .box-ram {
    border-color: rgba(96, 165, 250, 0.45);
    background: rgba(30, 58, 138, 0.14);
  }
  .box-gpu {
    border-color: rgba(242, 95, 108, 0.5);
    background: rgba(185, 28, 43, 0.12);
  }
  .box-sec {
    border-color: rgba(52, 211, 153, 0.45);
    background: rgba(6, 78, 59, 0.14);
  }
  .pt {
    font-family: Consolas, monospace;
    font-size: 11px;
    font-weight: 700;
    color: #d4d4d8;
  }
  .pt-name {
    font-size: 13.5px;
    font-weight: 700;
    color: #ffffff;
  }
  .pt-desc {
    font-size: 11.5px;
    color: #a1a1aa;
    line-height: 1.38;
  }
  .arrow-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: #f25f6c;
    font-family: Consolas, monospace;
    font-size: 10px;
    font-weight: 700;
  }
  .arrow-line {
    width: 28px;
    height: 2px;
    background: #f25f6c;
    position: relative;
  }
  .arrow-line::after {
    content: '';
    position: absolute;
    right: -2px;
    top: -4px;
    border-left: 8px solid #f25f6c;
    border-top: 5px solid transparent;
    border-bottom: 5px solid transparent;
  }
  .footer-bar {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    border-top: 1px dashed rgba(255,255,255,0.18);
    padding-top: 14px;
  }
  .foot-card {
    border: 1px solid rgba(255,255,255,0.14);
    border-radius: 10px;
    padding: 10px 14px;
    background: rgba(255,255,255,0.03);
    font-size: 12px;
  }
  .foot-card strong {
    display: block;
    color: #f5f5f7;
    margin-bottom: 2px;
  }
  .foot-card span {
    color: #a1a1aa;
    font-size: 11.5px;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="topbar">
      <div class="brand">
        <div class="dot-crimson"></div>
        <div>
          <div class="h1">newyear.date — End-to-End Wireframed System Architecture (Point A → Point Z)</div>
          <div class="sub">Client-Sovereign Execution: UI Layer → RAM Transferables → Multi-Lane CPU Rack → WebGPU AI Capacitor → Cryptographic Zero-Upload Output</div>
        </div>
      </div>
      <div class="badges">
        <div class="badge">609+ Free Tools · 14 Hubs</div>
        <div class="badge">Qwen 2.5 + Llama 3.2 Quant</div>
        <div class="badge badge-crimson">0.00 BYTES SERVER EGRESS</div>
      </div>
    </div>

    <div class="pipeline-row">
      <!-- STAGE 1: USER VIEWPORT & RAM INGESTION -->
      <div class="col">
        <div class="col-tag">STAGE 1 · POINT A → F</div>
        <div class="col-title">1. User Surface &amp; RAM Ingest</div>

        <div class="box">
          <div class="pt">[A] EDGE DELIVERY (ASTRO SSG)</div>
          <div class="pt-name">662+ Static Routes + Service Worker</div>
          <div class="pt-desc">Cloudflare CDN serves immutable HTML, CSS tokens, and /sw.js shell. Zero backend API endpoints exist.</div>
        </div>

        <div class="box box-sec">
          <div class="pt">[B] SECURITY HEADERS &amp; CSP</div>
          <div class="pt-name">COOP/COEP · Strict CSP · Ad Isolation</div>
          <div class="pt-desc">Enables SharedArrayBuffer on WASM routes; AdSlotFrame sandbox &amp; sanitize.ts block XSS &amp; proto-pollution.</div>
        </div>

        <div class="box">
          <div class="pt">[C] OS &amp; DEVICE BRAIN</div>
          <div class="pt-name">Windows · macOS · Linux · iOS · Android</div>
          <div class="pt-desc">Detects mobile/tablet/desktop viewport &amp; RAM caps (75MB–500MB), adapting UI rail &amp; worker pool live.</div>
        </div>

        <div class="box box-ram">
          <div class="pt">[D–F] USER DROP → BROWSER RAM</div>
          <div class="pt-name">OmniDrop Magic Bytes + ArrayBuffer</div>
          <div class="pt-desc">User selects/drops file. Magic bytes verify true MIME; file moves into raw binary ArrayBuffer inside RAM (0 network packets).</div>
        </div>
      </div>

      <div class="arrow-col">
        <div>ZERO</div>
        <div class="arrow-line"></div>
        <div>COPY</div>
      </div>

      <!-- STAGE 2: CPU WORKER RACK & HEAVY WASM -->
      <div class="col">
        <div class="col-tag">STAGE 2 · POINT G → M</div>
        <div class="col-title">2. CPU Worker Rack &amp; WASM</div>

        <div class="box box-ram">
          <div class="pt">[G–H] TRANSFERABLE DISPATCH</div>
          <div class="pt-name">Adaptive CPU Rack (2–4 Worker Lanes)</div>
          <div class="pt-desc">worker-client.ts moves ArrayBuffer pointer ownership to off-main-thread lanes round-robin. UI never freezes.</div>
        </div>

        <div class="box">
          <div class="pt">[I] DOCUMENT ENGINE</div>
          <div class="pt-name">pdf-lib + Canvas Binary Rewriter</div>
          <div class="pt-desc">Merges, compresses, watermarks, &amp; permanently black-box redacts PDFs inside isolated worker RAM.</div>
        </div>

        <div class="box">
          <div class="pt">[J] ANALYTICAL OLAP ENGINE</div>
          <div class="pt-name">DuckDB-WASM 100MB+ CSV/Parquet</div>
          <div class="pt-desc">Zero-copy FileReader mount + strict read-only SELECT guard against DDL/write statements &amp; SQL injection.</div>
        </div>

        <div class="box">
          <div class="pt">[K–M] MEDIA &amp; VISION WASM</div>
          <div class="pt-name">FFmpeg.wasm · WebCodecs · Tesseract OCR</div>
          <div class="pt-desc">Local video trimming, MP3 extraction, AVIF/MozJPEG codecs, and private LSTM OCR—no cloud queues or watermarks.</div>
        </div>
      </div>

      <div class="arrow-col">
        <div>RAG</div>
        <div class="arrow-line"></div>
        <div>GPU</div>
      </div>

      <!-- STAGE 3: WEBGPU AI CAPACITOR & HYBRID RAG -->
      <div class="col col-highlight">
        <div class="col-tag">STAGE 3 · POINT N → T</div>
        <div class="col-title">3. WebGPU AI Capacitor &amp; RAG</div>

        <div class="box box-gpu">
          <div class="pt">[N–O] GPU HARDWARE &amp; F16 ROUTER</div>
          <div class="pt-name">navigator.gpu + q4f16_1 ⇄ q4f32_1</div>
          <div class="pt-desc">Probes GPU adapter vendor, maxBufferMB &amp; shader-f16. Auto-selects FP16 shaders or downgrades cleanly to FP32.</div>
        </div>

        <div class="box box-gpu">
          <div class="pt">[P–Q] LOCAL QUANT CAPACITOR</div>
          <div class="pt-name">Qwen 2.5 (0.5–3B) &amp; Llama 3.2 (1–3B)</div>
          <div class="pt-desc">MLC WebLLM caches weights in Cache/IndexedDB; executes real tok/s GPU benchmarks, abort, &amp; KV-cache reset in VRAM.</div>
        </div>

        <div class="box">
          <div class="pt">[R–S] OFFLINE HYBRID RAG INDEX</div>
          <div class="pt-name">MiniSearch BM25 + q8 Neural Vectors</div>
          <div class="pt-desc">609+ tool cards + Xenova/all-MiniLM-L6-v2 IndexedDB vectors + RAM-chunked user documents fused with zero API keys.</div>
        </div>

        <div class="box">
          <div class="pt">[T] STRUCTURED ACTION ENGINE</div>
          <div class="pt-name">Zod Contract Router &amp; Tool Port Graph</div>
          <div class="pt-desc">Validates OPEN_TOOL, SQL, FFmpeg &amp; multi-step DAG schemas deterministically; CPU fallback always ready if offline.</div>
        </div>
      </div>

      <div class="arrow-col">
        <div>BLOB</div>
        <div class="arrow-line"></div>
        <div>OUT</div>
      </div>

      <!-- STAGE 4: DAG RECIPES, SECURITY & ZERO-UPLOAD VERIFICATION -->
      <div class="col">
        <div class="col-tag">STAGE 4 · POINT U → Z</div>
        <div class="col-title">4. Cryptographic Output &amp; Proof</div>

        <div class="box box-sec">
          <div class="pt">[U–V] CRYPTO VAULT &amp; SCRUBBERS</div>
          <div class="pt-name">AES-256-GCM .forgevault · EXIF/Secret Strip</div>
          <div class="pt-desc">310k PBKDF2-SHA256 vaulting, binary EXIF/GPS &amp; PDF XMP stripping, AI prompt secret anonymization, CSV formula guard.</div>
        </div>

        <div class="box">
          <div class="pt">[W] STATELESS DAG SHARING</div>
          <div class="pt-name">Fresh Recipes #r= URL Fragment Compiler</div>
          <div class="pt-desc">Encodes chained tool steps directly in URL hash (#r=..., 16KB capped &amp; prototype-sanitized)—shared without any DB.</div>
        </div>

        <div class="box">
          <div class="pt">[X–Y] LICENSE &amp; OUTPUT DELIVERY</div>
          <div class="pt-name">800-Pkg SPDX Gate + Local Blob URL</div>
          <div class="pt-desc">Build gate blocks AGPL/GPL copyleft; processed outputs download directly via local memory Blob with zero watermarks.</div>
        </div>

        <div class="box box-sec">
          <div class="pt">[Z] E2E NETWORK AUDIT PROOF</div>
          <div class="pt-name">DevTools + Playwright 0-Byte Egress Gate</div>
          <div class="pt-desc">Live telemetry pill &amp; automated Playwright E2E suite assert zero outbound file upload requests on every release.</div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <div class="foot-card">
        <strong>Unique Engine Advantage #1</strong>
        <span>Browser performs the compute (CPU Rack + WebGPU VRAM), driving marginal server hosting cost to ~$0 so all 609+ tools stay 100% free forever.</span>
      </div>
      <div class="foot-card">
        <strong>Unique Engine Advantage #2</strong>
        <span>Privacy is physical architecture, not a "1-hour auto-delete" promise: dropped documents never serialize onto a wire.</span>
      </div>
      <div class="foot-card">
        <strong>Unique Engine Advantage #3</strong>
        <span>Resilient 3-tier AI stack degrades gracefully: q4f16_1 WebGPU → q4f32_1 Shader Fallback → Offline CPU MiniSearch Hybrid RAG.</span>
      </div>
      <div class="foot-card">
        <strong>Unique Engine Advantage #4</strong>
        <span>Cross-OS adaptive behavior tailors RAM caps, worker lanes, touch layouts &amp; keyboard shortcuts for Windows, macOS, Linux, iOS &amp; Android.</span>
      </div>
    </div>
  </div>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1180 }, deviceScaleFactor: 1.5 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.screenshot({ path: outPath, type: 'png', fullPage: true });
    console.log('Generated wireframe diagram:', outPath);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

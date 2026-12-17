# newyear.date — 100% Free Browser-Local AI & 609+ File Utility Workspace

[![Checks: Typecheck, Build & E2E](https://img.shields.io/badge/Checks-Typecheck%20%7C%20Build%20%7C%20E2E-brightgreen.svg)](https://newyear.date)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![100% Free Forever](https://img.shields.io/badge/Price-%240%20Free%20Forever-success.svg)](https://newyear.date)
[![Zero Uploads](https://img.shields.io/badge/Outbound%20File%20Data-0.00%20Bytes-blue.svg)](https://newyear.date/privacy)
[![Built with Astro + React + WASM + WebGPU](https://img.shields.io/badge/Stack-Astro%20%7C%20React%20%7C%20WASM%20%7C%20WebGPU-black.svg)](https://newyear.date/features)

**Start every file fresh. Locally in your browser.**  
Live Web App: **[https://newyear.date](https://newyear.date)** · Studio: **[https://newyear.date/studio](https://newyear.date/studio)** · Playbooks: **[https://newyear.date/blog](https://newyear.date/blog)** · RSS: **[https://newyear.date/rss.xml](https://newyear.date/rss.xml)** · X: **[@Newyeardotdate](https://x.com/Newyeardotdate)** · LinkedIn: **[Raghav Diwan](https://www.linkedin.com/in/raghav-diwan/)**

`newyear.date` (by **VMS Productions**) is a **100% free, zero-upload, local-first utility super-workspace** combining **609+ file, document, image, media, data, security, and developer tools** with **Prompt-to-Dashboard Vibe Workflows** and **Offline Hybrid RAG AI**. Anyone can use and utilize the entire platform without accounts, subscriptions, watermarks, or file-size paywalls.

---

## Core Capabilities & Unique Feature Set

- **Verifiable `0.00 Bytes Sent` Privacy Sandbox:** All file transformations execute inside your own browser RAM, isolated Web Workers, WebAssembly, Web Crypto, and optional WebGPU shaders—monitored live by a `PerformanceObserver` + `fetch` network auditor (`src/utils/network-audit.ts`).
- **609+ Free Browser-Local Tools (`src/registry/tools.manifest.ts`):**
  - **PDF & OCR:** Merge, split, rotate, watermark, raster-redact, `<200 KB` target-size shrink, and multi-language **Tesseract.js WASM OCR** (`src/engines/pdf-engine.ts`, `src/engines/heavy-wasm-engine.ts`).
  - **Images & Vision:** HEIC/AVIF/WebP/PNG/JPG conversion, batch social crops, EXIF & GPS metadata scrubbing, and **WebGPU RMBG-1.4 AI Background Removal** (`src/engines/image-engine.ts`).
  - **Media & Audio:** Natural-language **FFmpeg.wasm** clip planning and local **Whisper** `.srt` / `.vtt` auto-subtitles.
  - **Big Data & SQL:** **DuckDB-WASM** 100 MB+ CSV & Parquet mounting (`BROWSER_FILEREADER`) with read-only Natural-Language-to-SQL analytics and inline SVG charts.
  - **Security & Archives:** `window.crypto.subtle` PBKDF2 (600,000 iterations) + AES-256-GCM `.forgevault` encryption, SHA-256/512 checksums, and `fflate` ZIP tools (`src/engines/crypto-archive-engine.ts`).
- **Prompt-to-Dashboard Vibe Workflows (`src/ai/vibe-planner.ts` & `src/ai/tool-ports.ts`):** Describe any multi-step goal in plain English to generate an editable pipeline with automatic format bridging and stateless `#r=` URL sharing.
- **Offline Hybrid RAG (`NewYear AI`):** Combines **MiniSearch** BM25 lexical retrieval (`<5 ms`), **IndexedDB** `Xenova/all-MiniLM-L6-v2` dense embeddings, and opt-in **WebLLM** (`Qwen 2.5` / `Llama 3.2`) constrained by strict **Zod** action contracts (`src/ai/orchestrator/action-router.ts`).

---

## Architecture Overview

```text
src/
├── ai/                  # Vibe planner, tool port auto-bridging, WebLLM & Hybrid RAG workers
├── components/          # Astro + React Spatial Studio UI, OmniDropZone, HeavyWasmPanels
├── config/              # Canonical & subdomain host routing (newyear.date)
├── content/             # Editorial blogs & platform guides (/blog)
├── engine/              # Sequential in-memory pipeline runner
├── engines/             # PDF, Image, Crypto/ZIP, Dev/Data, Offline RAG, Heavy WASM engines
├── i18n/                # Multi-language static dictionaries (en, es, de, fr, hi, ja)
├── layouts/             # BaseLayout with @graph JSON-LD, OpenGraph & PWA SW registration
├── pages/               # 650+ static Astro routes (/tools/[toolSlug], /r/[recipeSlug], /blog)
├── registry/            # Typed manifest of 609+ tools & starter packs
├── state/               # Zustand workspace store & Dexie IndexedDB local progression
├── utils/               # Hardware probe & live 0.00 B network isolation auditor
└── workers/             # Dedicated compute Web Worker with zero-copy Transferable buffers
```

---

## Local Development & Verification

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server
npm run dev

# 3. Typecheck, SPDX license audit & static production build
npm run audit:spdx
npm run typecheck
npm run build

# 4. Run zero-upload & SEO Playwright E2E suite
npm run test:e2e
```

---

## Privacy & Open-Web Guarantee

- **Zero server-side file storage:** User documents never leave browser memory.
- **Zero accounts required:** All preferences, Vibe dashboards, and local vectors live strictly in your browser's `IndexedDB` / `localStorage`.
- **Verifiable client execution:** Open your browser DevTools → Network tab while running tools to confirm `0.00 Bytes` of user payload leaves your machine.

Explore all 609+ tools free at **[https://newyear.date](https://newyear.date)**.

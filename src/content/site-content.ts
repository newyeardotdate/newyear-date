export interface FeatureHighlight {
  badge: string;
  title: string;
  summary: string;
  detail: string;
  href: string;
  ctaLabel: string;
  exclusive?: boolean;
}

export interface BlogArticle {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  publishedAt: string;
  publishedIso?: string;
  author?: string;
  readMinutes: number;
  keywords?: string[];
  freeAnnouncement?: string;
  keyTakeaways?: string[];
  relatedToolSlug: string;
  relatedToolLabel: string;
  secondaryToolSlug?: string;
  secondaryToolLabel?: string;
  sections: { heading: string; body: string }[];
}

export const PLATFORM_FEATURES: FeatureHighlight[] = [
  {
    badge: 'Hero · Auto-Bridge',
    title: 'Vibe Workflow (Prompt-to-Dashboard)',
    summary: 'Describe any multi-step goal in plain English to generate a custom, editable mini-dashboard across 609 tools.',
    detail: 'Incompatible steps (like HEIC photos into PDF merge) are automatically bridged locally, with inline parameter sliders, sequential in-memory execution, and zero sign-in.',
    href: '/studio#view=vibe',
    ctaLabel: 'Open Vibe Builder',
    exclusive: true,
  },
  {
    badge: 'Hero · Zero API Tokens',
    title: 'NewYear AI & Offline WebGPU RAG',
    summary: 'Search all 609 tools or dropped files locally using MiniSearch, IndexedDB vectors, and opt-in WebGPU LLMs.',
    detail: 'Skip API keys and paid credits. Capable GPUs can run Qwen 2.5 or Llama 3.2 directly in browser VRAM, while any device gets instant CPU routing.',
    href: '/studio#tab=ai',
    ctaLabel: 'Ask NewYear AI',
    exclusive: true,
  },
  {
    badge: 'Hero · 0 B Uploaded',
    title: 'Verified 0 B Outbound Sandbox',
    summary: 'PDF merges, EXIF scrubbing, SQL queries, and AES-256 locks run inside isolated Web Workers on your device.',
    detail: 'A live network auditor tracks every session at 0 Bytes Uploaded while your saved dashboards and preferences stay inside IndexedDB (newyear_date_vault_v1).',
    href: '/studio',
    ctaLabel: 'Open Private Studio',
    exclusive: true,
  },
  {
    badge: 'Hero · Stateless #r=',
    title: 'Zero-Login #r= Links & Custom Layouts',
    summary: 'Share multi-tool workflows via compressed #r= URL hashes, export .json backups, and organize your Studio blocks.',
    detail: 'Reorder or hide workspace sections to match how you work, or open any shared #r= workflow link cleanly with zero server round-trips.',
    href: '/studio#view=vibe',
    ctaLabel: 'Try Shareable Workflows',
    exclusive: true,
  },
];

export const BLOG_POSTS: BlogArticle[] = [
  {
    slug: 'newyear-date-unique-feature-set-609-free-local-tools',
    title: 'Inside newyear.date: 609+ Free Browser-Local Tools, Vibe Workflows & Offline AI with Zero Uploads',
    excerpt: 'Discover our unique value proposition: a completely free, zero-login, zero-upload super-workspace combining 609+ instant utilities, Prompt-to-Dashboard Vibe Workflows, and local WebGPU RAG.',
    category: 'Platform & USP',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 7,
    keywords: ['free web tools', 'browser-local workspace', 'Vibe Workflow', 'zero upload PDF converter', 'newyear.date'],
    freeAnnouncement: '100% Free Forever: Every single one of the 609+ tools, Vibe Workflows, and NewYear AI lookups on newyear.date is unlocked for everyone with zero paywalls, zero sign-in, and zero watermarks.',
    keyTakeaways: [
      'All 609+ PDF, image, video, CSV/Parquet, security, and developer utilities run strictly inside your own browser RAM with 0.00 Bytes sent to any server.',
      'Vibe Workflow turns a plain-English sentence into an editable multi-step dashboard with automatic format bridging and stateless #r= sharing.',
      'Anyone can use and utilize the entire platform completely free — students, freelancers, developers, creators, and enterprise teams alike.',
    ],
    relatedToolSlug: 'pdf-compress',
    relatedToolLabel: 'Try Free PDF Compressor',
    secondaryToolSlug: 'natural-language-sql-studio',
    secondaryToolLabel: 'Open Free SQL Studio',
    sections: [
      {
        heading: 'Why we built a single zero-upload workspace instead of 600 paywalled websites',
        body: 'Most people juggle a dozen ad-heavy websites just to merge a PDF, scrub EXIF GPS tags from a phone photo, trim a clip, or clean a CSV—only to hit a "2 files per day" paywall or forced email sign-up. newyear.date flips that model upside down: every single tool lives in one fast, calm, 100% free browser-local studio anyone can open and use immediately.',
      },
      {
        heading: 'Unique Feature #1: Prompt-to-Dashboard Vibe Workflows with Auto-Bridge',
        body: 'Instead of clicking through five separate pages manually, describe your goal in plain English—like "strip GPS from iPhone photos, convert to JPG, compress under 500KB, and zip them." Our local planner constructs an editable multi-step pipeline, automatically inserts compatibility bridges (such as HEIC-to-JPG or Image-to-PDF), and runs everything in memory with zero server round-trips.',
      },
      {
        heading: 'Unique Feature #2: Stateless #r= Shareable Workflows & Verifiable 0.00 Bytes Sent',
        body: 'Every custom workflow encodes cleanly into a compact base64url #r= URL fragment—bookmark it or send it to a teammate without creating an account or storing data in a remote database. Better yet, a live PerformanceObserver and fetch auditor watches every tab session so you can verify 0.00 Bytes Sent in real time.',
      },
      {
        heading: 'Unique Feature #3: Heavyweight WASM + Opt-In WebGPU AI Without API Fees',
        body: 'From Tesseract.js multi-language OCR and DuckDB-WASM 100MB+ CSV/Parquet querying to FFmpeg.wasm video clipping, Whisper auto-subtitles, RMBG-1.4 background removal, and opt-in Qwen 2.5 / Llama 3.2 WebGPU chat, newyear.date brings workstation-grade compute straight to your browser tab—100% free for anyone to utilize.',
      },
    ],
  },
  {
    slug: 'why-100-percent-free-browser-tools-win',
    title: 'The Power of a Truly Free Tool: Why Zero-Paywall Browser Utilities Outperform SaaS Subscriptions',
    excerpt: 'Subscription fatigue and hidden file-size paywalls slow down everyday creativity. Here is why 100% free client-side tools anyone can use instantly win on speed, trust, and adoption.',
    category: 'Free Tool Philosophy',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 6,
    keywords: ['free tool', 'free online PDF tools', 'no paywall utility', 'free image converter', 'browser tools'],
    freeAnnouncement: 'newyear.date is 100% free for anyone to use and utilize—no credit card, no daily file quota, and no watermarked exports.',
    keyTakeaways: [
      'Server-side SaaS tools charge subscriptions largely to pay for their own cloud CPU and storage bills—costs that vanish when computation runs on your own device.',
      'Instant availability without login friction turns a 5-minute sign-up chore into a 3-second file completion.',
      'Students, indie makers, nonprofits, and professionals worldwide get equal access to 609+ free tools.',
    ],
    relatedToolSlug: 'heic-to-jpg',
    relatedToolLabel: 'Use Free HEIC Converter',
    secondaryToolSlug: 'offline-pdf-ocr',
    secondaryToolLabel: 'Use Free Offline OCR',
    sections: [
      {
        heading: 'The hidden tax of "freemium" online converters',
        body: 'Every time a cloud converter asks you to upload a 12 MB PDF and then reveals a blurred preview behind a $9.99/month checkout wall, it wastes your time and exploits urgency. Those paywalls exist because server compute, bandwidth, and temporary cloud storage cost money per request.',
      },
      {
        heading: 'Zero server compute equals permanent free access for everyone',
        body: 'When files stay on your machine and execute inside Web Workers, WebAssembly, and Canvas/WebGPU APIs, our marginal compute cost for serving your 100th PDF merge or 500th image crop is zero. That architectural truth is why newyear.date can stay a genuinely free tool that anyone on earth can open and utilize without limits.',
      },
      {
        heading: 'Checkpoint: Put 609+ free tools in your browser bookmarks today',
        body: 'Whether you need to shrink a portal PDF under 200 KB, generate an invoice PDF, decode a JWT, scrub GPS EXIF metadata, or analyze a massive CSV with DuckDB SQL, open the Studio once and keep every free utility one click away—even when your Wi-Fi drops.',
      },
    ],
  },
  {
    slug: 'free-will-digital-sovereignty-and-local-software',
    title: 'Free Will in the Digital Age: Why Local-First Software Protects Human Agency',
    excerpt: 'Choice disappears when every document, photo, and thought must pass through opaque cloud gatekeepers. Local-first tools restore genuine digital free will and user sovereignty.',
    category: 'Digital Sovereignty',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 6,
    keywords: ['free will', 'digital sovereignty', 'local-first software', 'privacy agency', 'client-side encryption'],
    freeAnnouncement: 'Exercise your digital freedom with a 100% free tool anyone can run offline—your files, your hardware, your rules.',
    keyTakeaways: [
      'True digital free will requires tools that obey your commands locally rather than gating your own files behind remote terms of service.',
      'Client-side Web Crypto (PBKDF2 + AES-256-GCM) ensures only you hold the keys to sensitive documents.',
      'Zero-upload architecture removes silent surveillance and third-party training-data harvesting by default.',
    ],
    relatedToolSlug: 'encrypt-file',
    relatedToolLabel: 'Lock Files with Free AES-256',
    secondaryToolSlug: 'remove-metadata',
    secondaryToolLabel: 'Scrub EXIF & GPS Free',
    sections: [
      {
        heading: 'Agency begins where surveillance ends',
        body: 'Philosophers debate free will in abstract terms, yet in daily modern life our practical agency is shaped by software defaults. If editing a contract, transcribing a voice memo, or converting a family photo forces you to surrender bytes to an unknown server, your choice is constrained before you even click Save.',
      },
      {
        heading: 'Reclaiming compute on the device you already own',
        body: 'Modern laptops and phones ship with multi-core CPUs, gigabytes of unified memory, and capable GPUs—hardware you already paid for. Local-first software respects your free will by letting that hardware work solely for you, without telemetry hooks, account lock-in, or permission checks.',
      },
      {
        heading: 'Practical sovereignty with free client-side cryptography and metadata scrubbing',
        body: 'On newyear.date, anyone can freely encrypt private archives with 600,000-round PBKDF2 AES-256-GCM, raster-redact confidential PDFs, or strip hidden GPS coordinates from photos—completely free and verifiable at 0.00 Bytes Sent.',
      },
    ],
  },
  {
    slug: 'local-webgpu-ai-vs-cloud-ai-monopolies',
    title: 'Browser-Local AI & WebGPU: Running Private Models Without API Keys or Cloud Monopolies',
    excerpt: 'AI no longer belongs exclusively inside metered cloud data centers. See how WebGPU, quantized 4-bit weights, Whisper, and RMBG run real intelligence directly inside a free web tab.',
    category: 'Artificial Intelligence',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 7,
    keywords: ['local AI', 'WebGPU AI', 'WebLLM', 'free AI tool', 'private browser AI', 'Whisper in browser'],
    freeAnnouncement: 'Run NewYear AI, Whisper transcription, and RMBG-1.4 background removal 100% free in your browser—no API keys or token billing.',
    keyTakeaways: [
      '4-bit quantization (q4f16 / q8) shrinks capable models like Qwen 2.5 0.5B/1.5B, Llama 3.2 1B, and Whisper-tiny to fit inside standard browser VRAM.',
      'WebGPU unlocks native GPU shader acceleration from ordinary web pages with zero Python setup or terminal installs.',
      'Deterministic CPU routing guarantees instant AI utility even on devices without WebGPU.',
    ],
    relatedToolSlug: 'local-whisper-auto-subtitles',
    relatedToolLabel: 'Try Free Whisper Subtitles',
    secondaryToolSlug: 'webgpu-ai-background-remover',
    secondaryToolLabel: 'Try Free WebGPU BG Remover',
    sections: [
      {
        heading: 'From cloud-only AI meters to edge intelligence in your browser',
        body: 'For years, using AI meant sending private documents, prompts, and audio clips across the internet and paying per million tokens. Today, WebGPU and ONNX Runtime Web let browsers execute matrix multiplications directly on your local GPU—turning any open tab into a private AI workstation.',
      },
      {
        heading: 'Three real AI workloads running free inside newyear.date',
        body: 'First, NewYear AI routes across 609+ local tools or summarizes dropped files using MiniSearch + IndexedDB embeddings + optional WebLLM. Second, quantized Whisper-tiny transcribes video and audio tracks locally into crisp .srt and .vtt captions. Third, RMBG-1.4 segments image subjects cleanly on-device.',
      },
      {
        heading: 'Graceful degradation on every laptop and phone',
        body: 'Not every visitor has a high-VRAM GPU—and nobody should be forced into a 900 MB weight download before editing a single file. That is why every neural model on newyear.date stays strictly opt-in, while instant CPU heuristics and WASM tools work immediately for everyone for free.',
      },
    ],
  },
  {
    slug: 'elon-musk-first-principles-compute-and-local-ai-efficiency',
    title: 'Elon Musk, First-Principles Engineering & Why Local Compute Efficiency Matters for AI',
    excerpt: 'Applying Elon Musk’s famous engineering algorithm—question requirements, delete unnecessary parts, and optimize from physics—to strip out cloud bloat and build faster free tools.',
    category: 'AI & Engineering',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 6,
    keywords: ['Elon Musk first principles', 'AI compute efficiency', 'xAI lessons', 'zero server architecture', 'free AI tools'],
    freeAnnouncement: 'Built with ruthless engineering simplicity: delete the backend, eliminate upload latency, and deliver 609+ free tools everyone can use.',
    keyTakeaways: [
      'First-principles engineering asks what physics actually requires: transforming a 5 MB PDF does not physically require a round-trip to Virginia.',
      'As Elon Musk frequently emphasizes in manufacturing and xAI infrastructure, the best part is no part—and the fastest, cheapest server is no server.',
      'Deleting unnecessary cloud hops slashes latency, protects privacy, and keeps powerful utilities 100% free at global scale.',
    ],
    relatedToolSlug: 'prompt-to-ffmpeg-clip-planner',
    relatedToolLabel: 'Open Free FFmpeg Planner',
    secondaryToolSlug: 'duckdb-100mb-csv-parquet-viewer',
    secondaryToolLabel: 'Open Free DuckDB Viewer',
    sections: [
      {
        heading: 'Questioning the "upload everything to the cloud" requirement',
        body: 'Across rockets, EVs, and xAI compute clusters, Elon Musk popularized a five-step engineering discipline: make requirements less dumb, delete unnecessary parts or processes, simplify and optimize, accelerate cycle time, and automate. Look at traditional online file tools through that lens: why on earth do they upload your 20 MB file over cellular data to a cloud VM, queue it, process it, and make you download 20 MB back?',
      },
      {
        heading: 'The best backend is no backend',
        body: 'From physics and bandwidth alone, moving bytes across oceans when the user’s device already has 8+ CPU cores and WebAssembly is pure waste. By deleting the server queue, the authentication database, and the storage bucket from file processing, latency drops to milliseconds and security surface shrinks dramatically.',
      },
      {
        heading: 'Scaling a free tool to millions without burning venture cash',
        body: 'When every user brings their own browser compute, serving 10 users or 10 million users requires only static edge CDN caching—meaning newyear.date stays fast, sustainable, and 100% free for anyone on the planet to utilize.',
      },
    ],
  },
  {
    slug: 'open-source-wasm-and-webgpu-stack-powering-newyear-date',
    title: 'Open Source Technology Under the Hood: How WASM, DuckDB, FFmpeg, Tesseract & Transformers Power Free Tools',
    excerpt: 'A transparent look at the permissive open-source engines—Astro, pdf-lib, DuckDB-WASM, FFmpeg.wasm, Tesseract.js, MiniSearch, and WebLLM—making 609+ local tools possible.',
    category: 'Open Source Tech',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 7,
    keywords: ['open source technology', 'WebAssembly', 'DuckDB-WASM', 'FFmpeg.wasm', 'Tesseract.js', 'Transformers.js'],
    freeAnnouncement: 'Standing on the shoulders of open-source giants to keep all 609+ tools 100% free, transparent, and accessible to everyone.',
    keyTakeaways: [
      'Permissive open-source libraries (MIT / Apache-2.0 / BSD) compile C, C++, and Rust engines into portable WebAssembly modules inside any modern browser.',
      'Lazy code-splitting keeps initial page loads tiny while loading heavy WASM runtimes (DuckDB, FFmpeg, Tesseract) strictly on demand.',
      'Automated SPDX license auditing verifies supply-chain cleanliness across every locked dependency.',
    ],
    relatedToolSlug: 'duckdb-100mb-csv-parquet-viewer',
    relatedToolLabel: 'Run Free DuckDB-WASM',
    secondaryToolSlug: 'offline-pdf-ocr',
    secondaryToolLabel: 'Run Free Tesseract OCR',
    sections: [
      {
        heading: 'WebAssembly turned the browser into a universal open-source runtime',
        body: 'Ten years ago, serious video transcoding, optical character recognition, and columnar SQL analytics required native desktop binaries. Open-source compilers like Emscripten and LLVM changed everything—bringing FFmpeg, Tesseract, and DuckDB straight into memory-safe WebAssembly sandboxes.',
      },
      {
        heading: 'Inside our audited open-source stack',
        body: 'newyear.date pairs static Astro + React islands with pdf-lib for document surgery, fflate for zero-bloat ZIP archives, MiniSearch for instant BM25 search, Dexie for IndexedDB persistence, DuckDB-WASM for 100 MB+ CSV/Parquet queries, FFmpeg.wasm for media clipping, Tesseract.js for OCR, and Transformers.js + WebLLM for local AI.',
      },
      {
        heading: 'Why open-source architecture guarantees transparency and free access',
        body: 'Because every transformation runs via inspectable client-side modules inside your own browser DevTools, you never have to trust marketing promises—you can open the Network tab, confirm 0.00 Bytes Sent, and use every free tool freely.',
      },
    ],
  },
  {
    slug: 'complete-guide-to-offline-hybrid-rag-in-the-browser',
    title: 'Complete Guide to Offline Hybrid RAG: MiniSearch BM25 + IndexedDB Vectors + Zod Actions',
    excerpt: 'Learn how Retrieval-Augmented Generation works completely offline inside browser memory—combining lexical BM25, client-side MiniLM embeddings, and strict JSON action contracts.',
    category: 'RAG & Search AI',
    publishedAt: 'December 17, 2026',
    publishedIso: '2026-12-17',
    author: 'VMS Productions Editorial',
    readMinutes: 8,
    keywords: ['RAG', 'offline RAG', 'hybrid search', 'MiniSearch BM25', 'client-side vector search', 'WebLLM RAG'],
    freeAnnouncement: 'Try Offline Hybrid RAG free inside NewYear AI right now—index local PDFs, CSVs, and 609+ tools with zero cloud vector databases.',
    keyTakeaways: [
      'Lexical BM25 (MiniSearch) catches exact filenames, tool slugs, error codes, and file extensions in under 5 milliseconds.',
      'Semantic dense vectors (Xenova/all-MiniLM-L6-v2 q8 cached in IndexedDB) bridge synonyms and natural-language intent without server calls.',
      'Zod-validated JSON action envelopes turn retrieved context directly into runnable tools, SQL queries, FFmpeg plans, or Vibe Pipelines.',
    ],
    relatedToolSlug: 'local-llm-rag-pipeline-planner',
    relatedToolLabel: 'Open Free AI RAG Planner',
    secondaryToolSlug: 'ai-prompt-secret-anonymizer',
    secondaryToolLabel: 'Scrub AI Secrets Free',
    sections: [
      {
        heading: 'Why pure vector search alone fails for technical tools and files',
        body: 'Dense embeddings excel at fuzzy meaning ("shrink photos from my iPhone"), yet often fumble exact strings like "HEIC", "PBKDF2", or "AES-256-GCM". Hybrid RAG solves this by fusing fast BM25 keyword scores from MiniSearch with normalized cosine similarity from local vector embeddings.',
      },
      {
        heading: 'Chunking and querying dropped files privately in browser RAM',
        body: 'When you drop a PDF, CSV, JSON, or Markdown file into newyear.date, our local RAG engine slices readable text into overlapping 260-character chunks inside browser RAM, scores them against your question, and cites exact chunk excerpts—never transmitting a single byte to Pinecone, OpenAI, or any external API.',
      },
      {
        heading: 'From retrieved knowledge to verified action via Zod schemas',
        body: 'Instead of stopping at chat prose, NewYear AI validates model outputs against five strict Zod schemas (OPEN_TOOL, BUILD_PIPELINE, GENERATE_SQL, GENERATE_FFMPEG_PLAN, and ANSWER_ONLY). That turns RAG from a passive Q&A box into an active, 100% free local execution assistant.',
      },
    ],
  },
  {
    slug: 'zero-upload-privacy-architecture',
    title: 'Why Local Browser Tools Beat Cloud Converters for Sensitive PDFs',
    excerpt: 'Sending contracts, receipts, or ID scans to random websites adds unnecessary exposure. Here is how newyear.date handles PDFs directly in local memory.',
    category: 'Privacy & Architecture',
    publishedAt: 'December 16, 2026',
    publishedIso: '2026-12-16',
    author: 'VMS Productions Editorial',
    readMinutes: 4,
    keywords: ['zero upload PDF', 'local PDF compressor', 'private PDF merger'],
    freeAnnouncement: '100% Free PDF suite anyone can use locally with zero uploads.',
    relatedToolSlug: 'pdf-compress',
    relatedToolLabel: 'Open Free Compress PDF',
    secondaryToolSlug: 'pdf-redact',
    secondaryToolLabel: 'Open Free PDF Redactor',
    sections: [
      {
        heading: 'What happens on typical converter sites',
        body: 'Most free PDF websites upload your document to a backend queue, process it on someone else’s server, and hold a temporary copy for download. You rarely know who logs those files or how long backups stick around.',
      },
      {
        heading: 'Isolated workers inside your browser tab',
        body: 'In NewYear.date by VMS Productions, header sniffing reads local bytes on-device and pdf-lib runs inside a dedicated Web Worker using zero-copy ArrayBuffer transfers. Even if you disconnect from Wi-Fi after loading, PDFs keep converting normally.',
      },
    ],
  },
  {
    slug: 'inside-forgeai-offline-rag',
    title: 'Inside NewYear AI: Running Local BM25 and WebGPU RAG with 0 B Outbound',
    excerpt: 'How a 609-tool JSON index, MiniSearch retrieval, IndexedDB embeddings, and Zod-validated WebLLM actions work with zero servers.',
    category: 'Engineering & AI',
    publishedAt: 'December 16, 2026',
    publishedIso: '2026-12-16',
    author: 'VMS Productions Editorial',
    readMinutes: 5,
    keywords: ['NewYear AI', 'offline BM25', 'WebGPU RAG'],
    freeAnnouncement: 'Free forever for anyone—ask NewYear AI directly inside the Studio with 0 API keys.',
    relatedToolSlug: 'natural-language-sql-studio',
    relatedToolLabel: 'Open Free SQL Studio',
    sections: [
      {
        heading: 'Fast startup without heavy model downloads',
        body: 'The core studio never forces huge weights into your initial download. MiniSearch indexes every tool card inside a background worker on demand, while @huggingface/transformers vectors (all-MiniLM-L6-v2 q8) stay opt-in and cache in IndexedDB.',
      },
      {
        heading: 'Zod action contracts drive the UI directly',
        body: 'NewYear AI checks every model output against five strict Zod schemas (OPEN_TOOL, BUILD_PIPELINE, GENERATE_SQL, GENERATE_FFMPEG_PLAN, and ANSWER_ONLY) so natural prompts launch tools and #r= Fresh Recipes reliably.',
      },
    ],
  },
  {
    slug: 'strip-iphone-exif-gps-metadata',
    title: 'How Canvas Re-Encoding Clears Hidden GPS Metadata from Phone Photos',
    excerpt: 'Camera shots often store lens models, timestamps, and exact GPS coordinates. Re-encoding pixels locally removes those tags cleanly.',
    category: 'Images & Privacy',
    publishedAt: 'December 15, 2026',
    publishedIso: '2026-12-15',
    author: 'VMS Productions Editorial',
    readMinutes: 3,
    keywords: ['remove EXIF GPS', 'strip photo metadata', 'free EXIF scrubber'],
    freeAnnouncement: 'Scrub hidden GPS & camera metadata completely free in one click.',
    relatedToolSlug: 'remove-metadata',
    relatedToolLabel: 'Open Free EXIF Scrubber',
    sections: [
      {
        heading: 'What sits inside APP1 EXIF segments',
        body: 'JPEG and HEIC photos commonly embed an APP1 block holding camera serials and location coordinates. Posting unstripped originals online reveals where a photo was taken.',
      },
      {
        heading: 'Clean pixel exports via OffscreenCanvas',
        body: 'Decoding an image with createImageBitmap and exporting fresh pixels through OffscreenCanvas ensures only visual image data makes it into your final JPG, PNG, or WebP file.',
      },
    ],
  },
  {
    slug: 'chaining-reusable-recipes-with-r-hashes',
    title: 'Save Repetitive Prep Flows Using Shareable #r= Pipeline URLs',
    excerpt: 'Turn repeated photo stripping, PDF shrinking, or image crops into one-click workflows without any backend database.',
    category: 'Workflows',
    publishedAt: 'December 14, 2026',
    publishedIso: '2026-12-14',
    author: 'VMS Productions Editorial',
    readMinutes: 3,
    keywords: ['shareable #r= workflow', 'Vibe pipeline', 'free automation'],
    freeAnnouncement: 'Build and share unlimited #r= automation workflows free for anyone.',
    relatedToolSlug: 'heic-to-jpg',
    relatedToolLabel: 'Open Free HEIC Converter',
    sections: [
      {
        heading: 'Portable URLs instead of cloud accounts',
        body: 'Every multi-step pipeline encodes its steps and options into a compact base64url #r= fragment. Bookmark it or share the link: opening it restores the exact pipeline locally in one click.',
      },
    ],
  },
  {
    slug: 'local-csv-inspection-and-cleanup',
    title: 'Quick CSV Cleanup and Spreadsheet Previews in the Browser',
    excerpt: 'Check columns visually, remove duplicate rows, and convert CSVs into JSON or SQL inserts without waiting on bloated spreadsheets.',
    category: 'Data & Spreadsheets',
    publishedAt: 'December 13, 2026',
    publishedIso: '2026-12-13',
    author: 'VMS Productions Editorial',
    readMinutes: 3,
    keywords: ['free CSV cleaner', 'DuckDB CSV browser', 'CSV to JSON'],
    freeAnnouncement: 'Clean, deduplicate, and query massive CSVs free without Excel.',
    relatedToolSlug: 'csv-studio',
    relatedToolLabel: 'Open Free CSV Studio',
    sections: [
      {
        heading: 'Instant visual tables and fast cleanup',
        body: 'Drop any CSV file into newyear.date to preview clean rows right away, strip extra spaces, deduplicate repeated entries, and export ready-to-use JSON.',
      },
    ],
  },
  {
    slug: 'client-side-aes-256-gcm-vaults',
    title: 'Encrypting Personal Files with PBKDF2 and AES-256-GCM in Browser Crypto',
    excerpt: 'Use hardware-backed window.crypto.subtle to lock private files into .forgevault bundles on your own machine.',
    category: 'Security',
    publishedAt: 'December 12, 2026',
    publishedIso: '2026-12-12',
    author: 'VMS Productions Editorial',
    readMinutes: 4,
    keywords: ['AES-256-GCM browser encryption', 'Web Crypto API', 'free file encryptor'],
    freeAnnouncement: 'Encrypt and decrypt sensitive files completely free on your own machine.',
    relatedToolSlug: 'encrypt-file',
    relatedToolLabel: 'Open Free File Encryptor',
    sections: [
      {
        heading: '600,000 PBKDF2 rounds and fresh random salts',
        body: 'Each .forgevault bundle derives a unique 256-bit AES-GCM key using 600,000 PBKDF2-SHA256 iterations, a random 16-byte salt, and a 12-byte IV via Web Crypto.',
      },
    ],
  },
];

export interface FreeAssetItem {
  tag: string;
  title: string;
  summary: string;
  ctaHref: string;
  ctaLabel: string;
}

export const FREE_ASSET_OFFER = {
  badge: 'Open Studio Asset · $0 Forever',
  title: 'Everything on newyear.date is a free utility asset.',
  subtitle:
    'No trial timers, no token packs, and no watermarked downloads. Every tool, NewYear AI lookup, starter pack, and encrypted export stays unlocked for personal, student, and commercial work.',
  assets: [
    {
      tag: '609 Tools',
      title: 'Full Utility Suite Unlocked',
      summary: 'Unlimited PDF edits, batch photo conversions, data cleanup, and dev generators right in your tab.',
      ctaHref: '/studio#view=tools',
      ctaLabel: 'Browse all 609 tools',
    },
    {
      tag: '0 B API',
      title: 'Offline NewYear AI & RAG Pack',
      summary: 'Instant MiniSearch KB routing plus opt-in local WebGPU models that run cleanly without API keys.',
      ctaHref: '/studio#tab=ai',
      ctaLabel: 'Ask NewYear AI',
    },
    {
      tag: 'Fresh Recipes',
      title: 'Shareable #r= Fresh Recipes & Presets',
      summary: 'Pre-built multi-step pipelines you can run, customize, bookmark, or share as a static URL fragment.',
      ctaHref: '/recipes',
      ctaLabel: 'Open Fresh Recipes',
    },
    {
      tag: 'Zero Limits',
      title: 'Clean Exports & .forgevault Backups',
      summary: 'Download full-resolution PNG/WebP/PDF/SVG files and AES-256-GCM encrypted workspace backups freely.',
      ctaHref: '/studio',
      ctaLabel: 'Open Spatial Studio',
    },
  ] as FreeAssetItem[],
};

export const ABOUT_FACTS = {
  publisher: 'VMS Productions',
  copyrightNotice: '© 2026 VMS Productions. All rights reserved.',
  tagline: 'NewYear.date gives messy files a fresh start. Crafted locally by VMS Productions.',
  principles: [
    'Your files stay on your own computer. All computation runs strictly inside browser workers and RAM.',
    'Every tool works right away without subscriptions, watermarks, upload caps, or forced logins.',
    'Open local telemetry lets you verify 0 B outbound file traffic at a glance.',
  ],
};

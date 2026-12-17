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
    height: 1120px;
    background: #F5F5F7;
    background-image:
      radial-gradient(rgba(29, 29, 31, 0.055) 1px, transparent 1px),
      linear-gradient(180deg, #FFFFFF 0%, #F5F5F7 65%, #ECECEF 100%);
    background-size: 24px 24px, 100% 100%;
    color: #1D1D1F;
    font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  svg {
    width: 1920px;
    height: 1120px;
    display: block;
  }
  .mono { font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace; }
  .serif { font-family: Georgia, 'Times New Roman', serif; }
</style>
</head>
<body>
<svg viewBox="0 0 1920 1120" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#1D1D1F" />
    </marker>
    <marker id="arr-crimson" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#B91C2B" />
    </marker>
    <filter id="card-shadow" x="-5%" y="-5%" width="110%" height="115%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#1D1D1F" flood-opacity="0.06" />
    </filter>
  </defs>

  <!-- ARCHITECTURAL TITLE FRAME WITH EXTENDED CROSSHAIR RULES (matches reference top banner) -->
  <g transform="translate(560, 44)">
    <!-- Extended drafting hairlines -->
    <line x1="-100" y1="0" x2="900" y2="0" stroke="#AAAAAA" stroke-width="1.2" />
    <line x1="-100" y1="84" x2="900" y2="84" stroke="#AAAAAA" stroke-width="1.2" />
    <line x1="0" y1="-22" x2="0" y2="106" stroke="#AAAAAA" stroke-width="1.2" />
    <line x1="800" y1="-22" x2="800" y2="106" stroke="#AAAAAA" stroke-width="1.2" />
    <rect x="0" y="0" width="800" height="84" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.6" />
    <text x="400" y="42" text-anchor="middle" font-size="34" font-weight="700" fill="#1D1D1F" class="serif">
      newyear.date Architecture
    </text>
    <text x="400" y="69" text-anchor="middle" font-size="13.5" font-weight="600" fill="#B91C2B" letter-spacing="1.4" class="mono">
      POINT A → Z WIREFRAMED BLUEPRINT · 609+ TOOLS · 0.00 BYTES UPLOADED
    </text>
  </g>

  <!-- ==================== ROW 1 TOP-LEFT: USER FILES & EDGE INGRESS (A -> C) ==================== -->
  <!-- [ A-B · Edge Static & Security Gate ] -->
  <g transform="translate(76, 178)" filter="url(#card-shadow)">
    <rect width="268" height="148" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.8" />
    <!-- Globe / Edge + Shield Icon -->
    <g transform="translate(114, 18)" fill="none" stroke="#1D1D1F" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="20" cy="20" r="15" />
      <ellipse cx="20" cy="20" rx="7" ry="15" />
      <line x1="5" y1="20" x2="35" y2="20" />
    </g>
    <text x="134" y="80" text-anchor="middle" font-size="14.5" font-weight="700" class="mono">[ A–B · Edge &amp; User Files ]</text>
    <text x="134" y="102" text-anchor="middle" font-size="11.5" fill="#424245">662 Astro SSG · /sw.js Offline</text>
    <text x="134" y="120" text-anchor="middle" font-size="11.5" fill="#424245">COOP/COEP · Strict CSP · Ad Sandbox</text>
    <text x="134" y="137" text-anchor="middle" font-size="11" fill="#B91C2B" font-weight="600">Magic-Byte Drop · No Server Upload</text>
  </g>

  <!-- [ C-E · Browser RAM & OS Device Brain ] WITH CORNER BRACKETS -->
  <g transform="translate(422, 172)">
    <!-- Corner registration brackets -->
    <path d="M -14 10 L -14 -14 L 10 -14 M 288 -14 L 312 -14 L 312 10 M -14 150 L -14 174 L 10 174 M 288 174 L 312 174 L 312 150" fill="none" stroke="#1D1D1F" stroke-width="2" />
    <g filter="url(#card-shadow)">
      <rect width="298" height="160" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.8" />
      <!-- RAM Chip SVG Icon -->
      <g transform="translate(125, 16)" fill="none" stroke="#1D1D1F" stroke-width="1.8">
        <rect x="8" y="12" width="32" height="20" rx="2" />
        <line x1="14" y1="6" x2="14" y2="12" /><line x1="20" y1="6" x2="20" y2="12" /><line x1="26" y1="6" x2="26" y2="12" /><line x1="32" y1="6" x2="32" y2="12" />
        <line x1="14" y1="32" x2="14" y2="38" /><line x1="20" y1="32" x2="20" y2="38" /><line x1="26" y1="32" x2="26" y2="38" /><line x1="32" y1="32" x2="32" y2="38" />
        <line x1="2" y1="18" x2="8" y2="18" /><line x1="2" y1="26" x2="8" y2="26" />
        <line x1="40" y1="18" x2="46" y2="18" /><line x1="40" y1="26" x2="46" y2="26" />
      </g>
      <text x="149" y="80" text-anchor="middle" font-size="14.5" font-weight="700" class="mono">[ C–E · Browser RAM ]</text>
      <text x="149" y="102" text-anchor="middle" font-size="11.5" fill="#424245">Zero-Copy Transferable ArrayBuffers</text>
      <text x="149" y="120" text-anchor="middle" font-size="11.5" fill="#424245">OS/Device Brain: Win · macOS · Linux · iOS</text>
      <text x="149" y="138" text-anchor="middle" font-size="11" fill="#6E6E73">75–500 MB Safety Caps · XSS/SQL Sanitizer</text>
    </g>
  </g>

  <!-- ==================== TOP-RIGHT DASHED NO-CLOUD BOX (Z) ==================== -->
  <!-- [ T-Z · 0 Bytes Uploaded ] -->
  <g transform="translate(1480, 174)">
    <rect width="348" height="170" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="2" stroke-dasharray="10 7" filter="url(#card-shadow)" />
    <!-- Crossed Cloud Server Icon -->
    <g transform="translate(142, 16)" fill="none" stroke="#1D1D1F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 14 34 H 52 A 11 11 0 0 0 54 13 A 15 15 0 0 0 24 10 A 12 12 0 0 0 14 34 Z" />
      <rect x="22" y="34" width="22" height="12" rx="2" fill="#FFFFFF" />
      <line x1="10" y1="6" x2="56" y2="50" stroke="#B91C2B" stroke-width="2.6" />
      <line x1="56" y1="6" x2="10" y2="50" stroke="#B91C2B" stroke-width="2.6" />
    </g>
    <text x="174" y="92" text-anchor="middle" font-size="15.5" font-weight="800" fill="#1D1D1F" class="mono">[ X–Z · 0 Bytes Uploaded ]</text>
    <text x="174" y="114" text-anchor="middle" font-size="11.5" fill="#424245">100% Free Forever · Zero Watermarks</text>
    <text x="174" y="132" text-anchor="middle" font-size="11.5" fill="#424245">800-Pkg SPDX Audit · Network Auditor</text>
    <text x="174" y="150" text-anchor="middle" font-size="11" fill="#B91C2B" font-weight="700">Playwright E2E Zero-Egress Gate ✓</text>
  </g>

  <!-- ==================== CENTER ROW: 609 TOOLS -> CPU RACK -> VIBE -> #r= LINKS ==================== -->
  <!-- [ F-I · 609 Local Tools ] WITH CORNER BRACKETS -->
  <g transform="translate(566, 462)">
    <path d="M -14 10 L -14 -14 L 10 -14 M 276 -14 L 300 -14 L 300 10 M -14 154 L -14 178 L 10 178 M 276 178 L 300 178 L 300 154" fill="none" stroke="#1D1D1F" stroke-width="2" />
    <g filter="url(#card-shadow)">
      <rect width="286" height="164" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="2" />
      <!-- Crossed Wrench & Screwdriver -->
      <g transform="translate(121, 16)" fill="none" stroke="#1D1D1F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 34 8 L 10 32 M 8 34 L 12 30 M 32 10 L 38 4" />
        <path d="M 10 8 A 7 7 0 0 0 18 16 L 34 32 L 30 36 L 14 20 A 7 7 0 0 0 10 8 Z" />
      </g>
      <text x="143" y="80" text-anchor="middle" font-size="15" font-weight="800" class="mono">[ F–I · 609 Local Tools ]</text>
      <text x="143" y="102" text-anchor="middle" font-size="11.5" fill="#424245">14 JellyKit Hubs · EXIF &amp; XMP Scrubber</text>
      <text x="143" y="120" text-anchor="middle" font-size="11.5" fill="#424245">Safe SVG &lt;img&gt; · CSV Formula Neutralizer</text>
      <text x="143" y="138" text-anchor="middle" font-size="11" fill="#424245">AI Secret Anonymizer · Direct Blob Out</text>
    </g>
  </g>

  <!-- [ J-N · CPU Worker Rack & WASM Workers ] -->
  <g transform="translate(960, 462)" filter="url(#card-shadow)">
    <rect width="298" height="164" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.8" />
    <!-- Gears + Speed Lines -->
    <g transform="translate(122, 16)" fill="none" stroke="#1D1D1F" stroke-width="1.9" stroke-linecap="round">
      <line x1="2" y1="16" x2="14" y2="16" /><line x1="6" y1="24" x2="15" y2="24" /><line x1="0" y1="32" x2="12" y2="32" />
      <circle cx="34" cy="24" r="9" />
      <circle cx="34" cy="24" r="3" />
      <path d="M 34 11 V 14 M 34 34 V 37 M 21 24 H 24 M 44 24 H 47 M 25 15 L 27 17 M 41 31 L 43 33 M 43 15 L 41 17 M 27 31 L 25 33" />
    </g>
    <text x="149" y="80" text-anchor="middle" font-size="14.5" font-weight="800" class="mono">[ J–N · CPU Worker Rack ]</text>
    <text x="149" y="102" text-anchor="middle" font-size="11.5" fill="#424245">Adaptive 2–4 Isolated Worker Lanes</text>
    <text x="149" y="120" text-anchor="middle" font-size="11.5" fill="#424245">pdf-lib · DuckDB-WASM (Read-Only SQL)</text>
    <text x="149" y="138" text-anchor="middle" font-size="11" fill="#424245">FFmpeg.wasm · Tesseract Offline OCR</text>
  </g>

  <!-- [ O-Q · Vibe Workflows & Port Graph ] -->
  <g transform="translate(1312, 462)" filter="url(#card-shadow)">
    <rect width="260" height="164" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.8" />
    <!-- Flow Graph Icon -->
    <g transform="translate(106, 18)" fill="none" stroke="#1D1D1F" stroke-width="1.9" stroke-linecap="round">
      <rect x="2" y="14" width="12" height="10" rx="2" />
      <rect x="34" y="4" width="12" height="10" rx="2" />
      <rect x="34" y="24" width="12" height="10" rx="2" />
      <path d="M 14 19 H 24 V 9 H 34 M 24 19 V 29 H 34" />
    </g>
    <text x="130" y="80" text-anchor="middle" font-size="14" font-weight="800" class="mono">[ O–Q · Vibe Workflows ]</text>
    <text x="130" y="102" text-anchor="middle" font-size="11.5" fill="#424245">Multi-Step DAG Pipeline Runner</text>
    <text x="130" y="120" text-anchor="middle" font-size="11.5" fill="#424245">MIME Type Port Bridge</text>
    <text x="130" y="138" text-anchor="middle" font-size="11" fill="#424245">Deterministic Zod Schema Router</text>
  </g>

  <!-- [ R-S · #r= Share Links ] -->
  <g transform="translate(1624, 462)" filter="url(#card-shadow)">
    <rect width="236" height="164" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.8" />
    <!-- Share Network Nodes Icon -->
    <g transform="translate(94, 18)" fill="none" stroke="#1D1D1F" stroke-width="1.9">
      <circle cx="10" cy="20" r="5" />
      <circle cx="36" cy="10" r="5" />
      <circle cx="36" cy="30" r="5" />
      <line x1="15" y1="18" x2="31" y2="12" />
      <line x1="15" y1="22" x2="31" y2="28" />
    </g>
    <text x="118" y="80" text-anchor="middle" font-size="14.5" font-weight="800" class="mono">[ R–S · #r= Links ]</text>
    <text x="118" y="102" text-anchor="middle" font-size="11.5" fill="#424245">Stateless Base64URL Hash DAG</text>
    <text x="118" y="120" text-anchor="middle" font-size="11.5" fill="#424245">16 KB Capped &amp; Proto-Sanitized</text>
    <text x="118" y="138" text-anchor="middle" font-size="11" fill="#424245">1-Click Replay · Zero DB Needed</text>
  </g>

  <!-- ==================== BOTTOM ROW: INDEXEDDB VAULT + WEBGPU AI CAPACITOR ==================== -->
  <!-- [ T-U · Local IndexedDB Vault ] WITH CORNER BRACKETS -->
  <g transform="translate(306, 804)">
    <path d="M -14 10 L -14 -14 L 10 -14 M 332 -14 L 356 -14 L 356 10 M -14 156 L -14 180 L 10 180 M 332 180 L 356 180 L 356 156" fill="none" stroke="#1D1D1F" stroke-width="2" />
    <g filter="url(#card-shadow)">
      <rect width="342" height="166" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="1.8" />
      <!-- Database Cylinder + Refresh -->
      <g transform="translate(149, 14)" fill="none" stroke="#1D1D1F" stroke-width="1.9">
        <ellipse cx="22" cy="12" rx="14" ry="5" />
        <path d="M 8 12 V 32 A 14 5 0 0 0 36 32 V 12" />
        <path d="M 8 22 A 14 5 0 0 0 36 22" />
      </g>
      <text x="171" y="78" text-anchor="middle" font-size="14.5" font-weight="800" class="mono">[ T–U · Local IndexedDB Vault ]</text>
      <text x="171" y="100" text-anchor="middle" font-size="11.5" fill="#424245">OPFS + Cache API + HMAC Signed Save Keys</text>
      <text x="171" y="118" text-anchor="middle" font-size="11.5" fill="#424245">AES-256-GCM .forgevault (310k PBKDF2)</text>
      <text x="171" y="136" text-anchor="middle" font-size="11" fill="#424245">Zero-Key Offline Persistence &amp; Backups</text>
    </g>
  </g>

  <!-- [ V-W · WebGPU AI Capacitor & Hybrid RAG ] WITH CORNER BRACKETS -->
  <g transform="translate(946, 804)">
    <path d="M -14 10 L -14 -14 L 10 -14 M 390 -14 L 414 -14 L 414 10 M -14 156 L -14 180 L 10 180 M 390 180 L 414 180 L 414 156" fill="none" stroke="#B91C2B" stroke-width="2.2" />
    <g filter="url(#card-shadow)">
      <rect width="400" height="166" fill="#FFFFFF" stroke="#1D1D1F" stroke-width="2" />
      <!-- Neural Graph Icon -->
      <g transform="translate(174, 14)" fill="none" stroke="#1D1D1F" stroke-width="1.8">
        <circle cx="8" cy="14" r="4" /><circle cx="8" cy="30" r="4" />
        <circle cx="26" cy="8" r="4" /><circle cx="26" cy="22" r="4" stroke="#B91C2B" /><circle cx="26" cy="36" r="4" />
        <circle cx="44" cy="22" r="4" />
        <line x1="12" y1="14" x2="22" y2="9" /><line x1="12" y1="15" x2="22" y2="21" />
        <line x1="12" y1="29" x2="22" y2="23" /><line x1="12" y1="30" x2="22" y2="35" />
        <line x1="30" y1="9" x2="40" y2="20" /><line x1="30" y1="22" x2="40" y2="22" /><line x1="30" y1="35" x2="40" y2="24" />
      </g>
      <text x="200" y="78" text-anchor="middle" font-size="14.5" font-weight="800" class="mono">[ V–W · WebGPU AI Capacitor &amp; RAG ]</text>
      <text x="200" y="100" text-anchor="middle" font-size="11.5" fill="#424245">Qwen 2.5 (0.5–3B) + Llama 3.2 (1–3B) Local Quant</text>
      <text x="200" y="118" text-anchor="middle" font-size="11.5" fill="#B91C2B" font-weight="700">shader-f16 Probe · q4f16_1 ⇄ q4f32_1 · Live tok/s</text>
      <text x="200" y="136" text-anchor="middle" font-size="11" fill="#424245">MiniSearch BM25 + q8 Vectors + Chunked File RAG</text>
    </g>
  </g>

  <!-- ==================== WIREFRAMED ROUTING CONNECTORS ==================== -->
  <!-- User Files -> Browser RAM -->
  <line x1="344" y1="252" x2="410" y2="252" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <!-- User Files bottom drop -> 609 Local Tools -->
  <path d="M 164 326 L 164 544 L 552 544" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <!-- Browser RAM -> 609 Local Tools (solid right) -->
  <path d="M 720 252 L 764 252 L 764 448" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <!-- Browser RAM dashed direct links -->
  <path d="M 480 332 L 480 790" fill="none" stroke="#1D1D1F" stroke-width="1.6" stroke-dasharray="6 5" marker-end="url(#arr)" />
  <path d="M 552 332 L 552 406 L 622 406 L 622 448" fill="none" stroke="#1D1D1F" stroke-width="1.6" stroke-dasharray="6 5" marker-end="url(#arr)" />

  <!-- 609 Local Tools -> CPU Worker Rack (4 parallel Transferable Worker Lanes) -->
  <line x1="852" y1="518" x2="948" y2="518" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <line x1="852" y1="536" x2="948" y2="536" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <line x1="852" y1="554" x2="948" y2="554" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <line x1="852" y1="572" x2="948" y2="572" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />

  <!-- Top Bus Junction [ + ] -> 0 Bytes Uploaded -->
  <text x="1146" y="294" text-anchor="middle" font-size="19" font-weight="700" class="mono" fill="#1D1D1F">[ + ]</text>
  <path d="M 800 462 L 800 288 L 1118 288" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <path d="M 1146 462 L 1146 312" fill="none" stroke="#1D1D1F" stroke-width="1.6" stroke-dasharray="6 5" />
  <path d="M 1176 288 L 1226 288 L 1226 238 L 1468 238" fill="none" stroke="#1D1D1F" stroke-width="1.8" stroke-dasharray="6 5" marker-end="url(#arr)" />

  <!-- 609 Local Tools <-> Vibe Workflows & #r= Links (top arc bridges) -->
  <path d="M 852 492 L 908 492 L 908 390 L 1442 390 L 1442 450" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <path d="M 1190 462 L 1190 422 L 1742 422 L 1742 450" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />

  <!-- CPU Worker Rack -> Vibe Workflows -> #r= Links -->
  <line x1="1258" y1="544" x2="1300" y2="544" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <line x1="1572" y1="544" x2="1612" y2="544" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />

  <!-- 609 Local Tools <-> Local IndexedDB Vault + Vault Self-Loop -->
  <path d="M 654 626 L 654 704 L 548 704 L 548 790" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <path d="M 616 804 L 616 740 L 700 740 L 700 638" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <path d="M 306 862 L 246 862 L 246 926 L 294 926" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />

  <!-- 609 Local Tools -> WebGPU AI Capacitor with signature Crimson Junction Node -->
  <path d="M 762 626 L 762 696 L 1060 696 L 1060 790" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr-crimson)" />
  <path d="M 852 598 L 910 598 L 910 886 L 934 886" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr-crimson)" />
  <!-- Signature Crimson Junction Node Dot (matches reference!) -->
  <circle cx="910" cy="696" r="9.5" fill="#B91C2B" stroke="#FFFFFF" stroke-width="2" />

  <!-- Vibe Workflows -> AI Capacitor + #r= Links <-> AI Capacitor dashed loop -->
  <path d="M 1442 626 L 1442 708 L 1220 708 L 1220 790" fill="none" stroke="#1D1D1F" stroke-width="1.8" marker-end="url(#arr)" />
  <path d="M 1742 626 L 1742 886 L 1358 886" fill="none" stroke="#1D1D1F" stroke-width="1.7" stroke-dasharray="6 5" marker-start="url(#arr)" marker-end="url(#arr)" />

  <!-- FOOTER ARCHITECTURAL LEGEND BAR -->
  <g transform="translate(76, 1022)">
    <rect width="1768" height="58" rx="10" fill="#FFFFFF" stroke="#1D1D1F" stroke-opacity="0.22" stroke-width="1.4" />
    <text x="24" y="25" font-size="12" font-weight="800" class="mono" fill="#B91C2B">POINT A–Z TRACE:</text>
    <text x="165" y="25" font-size="12" font-weight="600" fill="#1D1D1F">
      [A–B Edge SSG &amp; Strict CSP] → [C–E OS Brain &amp; RAM] → [F–I 609 Local Tools] → [J–N CPU Rack] → [O–S Vibe DAG &amp; #r= Links] → [T–U AES-256 Vault] → [V–W WebGPU AI] → [X–Z 0 Bytes Uploaded]
    </text>
    <text x="24" y="45" font-size="11.5" fill="#6E6E73">
      Solid lines = zero-copy memory / worker data paths · Dashed lines = offline telemetry &amp; bidirectional cache sync · Crimson dot = live WebGPU / CPU deterministic router split
    </text>
  </g>
</svg>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1120 }, deviceScaleFactor: 1.5 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.screenshot({ path: outPath, type: 'png', fullPage: true });
    console.log('Generated wireframed architecture diagram:', outPath);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

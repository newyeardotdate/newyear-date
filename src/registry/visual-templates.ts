export type TemplateSuite = 'all' | 'canva' | 'slides' | 'photos' | 'word' | 'pdf_data';

export interface TemplateThemeOption {
  id: 'crimson' | 'obsidian' | 'ocean' | 'sunset' | 'frost';
  label: string;
  primary: string;
  secondary: string;
  ink: string;
  accent: string;
}

export const TEMPLATE_THEMES: TemplateThemeOption[] = [
  { id: 'crimson', label: 'Crimson Atelier', primary: '#9B1220', secondary: '#F25F6C', ink: '#FFFFFF', accent: '#B91C2B' },
  { id: 'obsidian', label: 'Slate Pro', primary: '#141416', secondary: '#2C2C32', ink: '#FFFFFF', accent: '#E54857' },
  { id: 'ocean', label: 'Ocean Glass', primary: '#0F766E', secondary: '#38BDF8', ink: '#FFFFFF', accent: '#0F766E' },
  { id: 'sunset', label: 'Amber Editorial', primary: '#EA580C', secondary: '#FACC15', ink: '#1D1D1F', accent: '#C2410C' },
  { id: 'frost', label: 'Frost Minimal', primary: '#F5F5F7', secondary: '#E5E7EB', ink: '#1D1D1F', accent: '#B91C2B' },
];

export interface RichTemplateSpec {
  id: string;
  suite: Exclude<TemplateSuite, 'all'>;
  title: string;
  subtitle: string;
  badge: string;
  toolId: string;
  defaultHeadline: string;
  defaultSubline: string;
  defaultTheme: TemplateThemeOption['id'];
  supportsTheme: boolean;
  supportsTextCustom: boolean;
  sampleKind?: 'pdf' | 'image';
  buildPrefillText?: (headline: string, subline: string) => string;
  buildToolParams?: (headline: string, subline: string, theme: TemplateThemeOption) => Record<string, string | number | boolean>;
  previewKind:
    | 'launch-og'
    | 'pitch-slide'
    | 'ig-quote'
    | 'yt-thumb'
    | 'photo-golden'
    | 'photo-noir'
    | 'word-sow'
    | 'word-resume'
    | 'word-invoice'
    | 'pdf-nda'
    | 'pdf-redact'
    | 'data-saas'
    | 'media-podcast'
    | 'qr-wifi';
}

export const RICH_TEMPLATES: RichTemplateSpec[] = [
  {
    id: 'canva-2027-launch',
    suite: 'canva',
    title: '2027 Product Launch Hero',
    subtitle: 'MacOS showcase frame, theme gradient, headline & subhead on 1200×630 OG canvas',
    badge: 'Canva · Social OG 1200×630',
    toolId: 'photo-editor',
    defaultHeadline: 'Ship 100% Locally in 2027',
    defaultSubline: 'Zero Uploads · Browser RAM Studio',
    defaultTheme: 'obsidian',
    supportsTheme: true,
    supportsTextCustom: true,
    sampleKind: 'image',
    buildToolParams: (headline, subline, theme) => ({
      tplPreset: 'og',
      tplBg: theme.id === 'frost' ? 'frost' : theme.id,
      tplFrame: 'macos',
      tplPad: 9,
      tplRadius: 12,
      tplHeadline: headline,
      tplSubhead: subline,
      tplTextColor: theme.ink,
      tplFont: 'sans',
    }),
    previewKind: 'launch-og',
  },
  {
    id: 'slides-pitch-cover',
    suite: 'slides',
    title: 'Series-A Pitch Deck Cover',
    subtitle: 'Google Slides 16:9 widescreen executive cover with bold title & founder tagline',
    badge: 'Google Slides · 16:9 Deck',
    toolId: 'photo-editor',
    defaultHeadline: 'Reinventing Local-First AI',
    defaultSubline: 'Seed & Series A Overview · Q1 2027',
    defaultTheme: 'crimson',
    supportsTheme: true,
    supportsTextCustom: true,
    buildToolParams: (headline, subline, theme) => ({
      tplPreset: 'yt',
      tplBg: theme.id === 'frost' ? 'frost' : theme.id,
      tplFrame: 'shadow',
      tplPad: 8,
      tplRadius: 10,
      tplHeadline: headline,
      tplSubhead: subline,
      tplTextColor: theme.ink,
      tplFont: 'sans',
    }),
    previewKind: 'pitch-slide',
  },
  {
    id: 'canva-ig-quote',
    suite: 'canva',
    title: 'Editorial Quote Carousel',
    subtitle: 'Canva 1:1 square post pairing bold cursive script with clean attribution',
    badge: 'Canva · Instagram 1:1',
    toolId: 'photo-editor',
    defaultHeadline: 'Privacy is not a feature — it is the architecture.',
    defaultSubline: '@Newyeardotdate · Local Studio',
    defaultTheme: 'frost',
    supportsTheme: true,
    supportsTextCustom: true,
    buildToolParams: (headline, subline, theme) => ({
      tplPreset: 'ig-sq',
      tplBg: theme.id === 'frost' ? 'frost' : theme.id,
      tplFrame: 'shadow',
      tplPad: 12,
      tplRadius: 18,
      tplHeadline: headline,
      tplSubhead: subline,
      tplTextColor: theme.ink,
      tplFont: 'cursive',
    }),
    previewKind: 'ig-quote',
  },
  {
    id: 'canva-yt-thumb',
    suite: 'canva',
    title: 'High-CTR YouTube Thumbnail',
    subtitle: '1280×720 high-contrast creator thumbnail with punchy typography & border frame',
    badge: 'Canva · YouTube 16:9',
    toolId: 'photo-editor',
    defaultHeadline: '609 TOOLS · $0 FOREVER',
    defaultSubline: 'No Login · Offline WebGPU',
    defaultTheme: 'sunset',
    supportsTheme: true,
    supportsTextCustom: true,
    sampleKind: 'image',
    buildToolParams: (headline, subline, theme) => ({
      tplPreset: 'yt',
      tplBg: theme.id,
      tplFrame: 'shadow',
      tplPad: 6,
      tplRadius: 8,
      tplHeadline: headline,
      tplSubhead: subline,
      tplTextColor: theme.ink,
      tplFont: 'sans',
    }),
    previewKind: 'yt-thumb',
  },
  {
    id: 'photos-golden-film',
    suite: 'photos',
    title: 'Golden Hour Film Preset',
    subtitle: 'Google Photos-inspired Warmth (+26), Vibrance (+18), Curve Lift & Grain',
    badge: 'Google Photos · Film Grade',
    toolId: 'photo-editor',
    defaultHeadline: 'Golden Hour · 35mm',
    defaultSubline: 'Warmth +26 · Film Grain',
    defaultTheme: 'sunset',
    supportsTheme: false,
    supportsTextCustom: true,
    sampleKind: 'image',
    buildToolParams: (headline, subline) => ({
      tplPreset: 'ig-45',
      tplBg: 'frost',
      tplFrame: 'shadow',
      tplPad: 8,
      tplRadius: 6,
      tplWarmth: 26,
      tplSaturation: 118,
      tplContrast: 108,
      tplCurveShadows: 10,
      tplCurveHighs: -8,
      tplEffect: 'grain',
      tplHeadline: headline,
      tplSubhead: subline,
      tplTextColor: '#FFFFFF',
      tplFont: 'cursive',
    }),
    previewKind: 'photo-golden',
  },
  {
    id: 'photos-studio-noir',
    suite: 'photos',
    title: 'Monochrome Studio Noir',
    subtitle: 'High-contrast B&W gallery grade with deep shadow curve & subtle vignette',
    badge: 'Google Photos · B&W Noir',
    toolId: 'photo-editor',
    defaultHeadline: 'Monochrome Study',
    defaultSubline: 'Contrast +28 · Vignette',
    defaultTheme: 'obsidian',
    supportsTheme: false,
    supportsTextCustom: true,
    sampleKind: 'image',
    buildToolParams: (headline, subline) => ({
      tplPreset: 'orig',
      tplBg: 'obsidian',
      tplFrame: 'shadow',
      tplPad: 8,
      tplRadius: 4,
      tplGrayscale: 100,
      tplContrast: 128,
      tplCurveShadows: -14,
      tplEffect: 'vignette',
      tplHeadline: headline,
      tplSubhead: subline,
      tplTextColor: '#FFFFFF',
      tplFont: 'mono',
    }),
    previewKind: 'photo-noir',
  },
  {
    id: 'word-consulting-sow',
    suite: 'word',
    title: 'Consulting Proposal & SOW',
    subtitle: 'Structured Microsoft Word & Docs proposal with scope, timeline & sign-off',
    badge: 'Word / Docs · .docx & PDF',
    toolId: 'text-to-pdf',
    defaultHeadline: 'Q1 Product Architecture & Security Proposal',
    defaultSubline: 'Prepared for Global Enterprise Client',
    defaultTheme: 'crimson',
    supportsTheme: false,
    supportsTextCustom: true,
    buildPrefillText: (headline, subline) =>
      `# ${headline}\n\n**Client:** ${subline}\n**Date:** ${new Date().toLocaleDateString()} · **Validity:** 30 Days\n\n## 1. Executive Summary\nDeliver a zero-upload, browser-native document and media pipeline reducing cloud infrastructure spend by 82% while guaranteeing strict client-side data residency.\n\n## 2. Scope & Deliverables\n- **Phase 1 (Weeks 1–2):** Core Web Worker & WASM pipeline setup\n- **Phase 2 (Weeks 3–4):** Custom UI templates, QA automation & security headers\n- **Phase 3 (Week 5):** Production Cloudflare deployment & team handoff\n\n## 3. Investment Summary\n| Milestone | Deliverable | Fee |\n| :--- | :--- | :--- |\n| Phase 1 | Architecture & Prototypes | $2,400 |\n| Phase 2 | Full Studio & Verification | $3,200 |\n| **Total** | **Fixed-Price Engagement** | **$5,600** |\n\n> Sign and export cleanly to .docx or PDF directly in browser RAM.`,
    previewKind: 'word-sow',
  },
  {
    id: 'word-ats-resume',
    suite: 'word',
    title: 'Executive ATS Resume (95+)',
    subtitle: 'Metrics-first Word resume tuned for Flesch clarity & recruiter ATS parsers',
    badge: 'Word · ATS Resume',
    toolId: 'ats-resume-checker',
    defaultHeadline: 'Jordan Lee — Principal Systems Engineer',
    defaultSubline: 'San Francisco, CA · Distributed WebGPU & Local-First Apps',
    defaultTheme: 'obsidian',
    supportsTheme: false,
    supportsTextCustom: true,
    buildPrefillText: (headline, subline) =>
      `# ${headline}\n${subline}\n\n## Experience\n**Staff Frontend Architect — Atelier Labs (2024–Present)**\n- Led architecture of client-side WebGPU document platform serving 180K monthly sessions with $0 server compute cost.\n- Reduced PDF export latency by 64% using zero-copy ArrayBuffer pipelines in Web Workers.\n- Shipped accessible design system improving mobile task completion by 38% across iOS and Android.\n\n**Senior Software Engineer — CloudScale (2021–2024)**\n- Built automated Playwright & security auditing suites cutting production regressions by 52%.\n- Managed cross-functional migration of 40+ internal data tools into unified browser workflows.`,
    previewKind: 'word-resume',
  },
  {
    id: 'word-agency-invoice',
    suite: 'word',
    title: 'Agency Retainer Invoice',
    subtitle: 'Multi-currency branded invoice with itemized sprints, discount & tax math',
    badge: 'Business · Invoice PDF',
    toolId: 'invoice-generator',
    defaultHeadline: 'INV-2027-108',
    defaultSubline: 'Acme Digital Studio LLC',
    defaultTheme: 'crimson',
    supportsTheme: false,
    supportsTextCustom: false,
    previewKind: 'word-invoice',
  },
  {
    id: 'pdf-nda-sign',
    suite: 'pdf_data',
    title: 'Mutual NDA & Multi-Page Sign',
    subtitle: 'Sign once, apply ink or stamp across every PDF page & export cleanly',
    badge: 'PDF Visual Studio',
    toolId: 'pdf-sign',
    defaultHeadline: 'Mutual Non-Disclosure Agreement',
    defaultSubline: 'Ready for Ink Signature',
    defaultTheme: 'crimson',
    supportsTheme: false,
    supportsTextCustom: false,
    sampleKind: 'pdf',
    previewKind: 'pdf-nda',
  },
  {
    id: 'pdf-burn-redact',
    suite: 'pdf_data',
    title: 'Legal Burn-In Redactor',
    subtitle: 'Rasterize & burn blackout boxes permanently so underlying text is stripped',
    badge: 'PDF Security · Burn-In',
    toolId: 'pdf-redact',
    defaultHeadline: 'Confidential Legal Review',
    defaultSubline: 'Zero Selectable Text Leak',
    defaultTheme: 'obsidian',
    supportsTheme: false,
    supportsTextCustom: false,
    sampleKind: 'pdf',
    previewKind: 'pdf-redact',
  },
  {
    id: 'data-saas-mrr',
    suite: 'pdf_data',
    title: 'SaaS Unit Economics & MRR',
    subtitle: 'Sortable 6-month MRR, CAC, LTV & Churn table with health profiler & bar chart',
    badge: 'Sheets & Charts',
    toolId: 'csv-chart',
    defaultHeadline: 'SaaS Revenue & Churn Q4–Q1',
    defaultSubline: '6-Month Growth Cohort',
    defaultTheme: 'obsidian',
    supportsTheme: false,
    supportsTextCustom: false,
    buildPrefillText: () =>
      'month,mrr_usd,active_teams,churn_pct,net_new\n2026-08,14200,118,2.1,2100\n2026-09,16850,141,1.8,2650\n2026-10,19400,164,1.6,2550\n2026-11,22900,196,1.4,3500\n2026-12,27600,238,1.1,4700\n2027-01,33400,285,0.9,5800',
    previewKind: 'data-saas',
  },
  {
    id: 'media-podcast-chain',
    suite: 'pdf_data',
    title: 'Podcast Voice Mastering Chain',
    subtitle: 'Sample audio pre-armed with Studio Voice Compressor, Presence EQ & Spectrum view',
    badge: 'Media · Audio EQ',
    toolId: 'audio-trimmer',
    defaultHeadline: 'Broadcast Voice Chain',
    defaultSubline: 'Presence +5dB · Compressor ON',
    defaultTheme: 'crimson',
    supportsTheme: false,
    supportsTextCustom: false,
    buildToolParams: () => ({
      tplPreset: 'podcast',
    }),
    previewKind: 'media-podcast',
  },
  {
    id: 'qr-guest-wifi',
    suite: 'pdf_data',
    title: 'Studio Guest Wi-Fi QR Card',
    subtitle: 'RFC-escaped WPA2 Wi-Fi network QR generator with crisp vector SVG export',
    badge: 'Utilities · Wi-Fi QR',
    toolId: 'qr-generator',
    defaultHeadline: 'Studio_Guest_5G',
    defaultSubline: 'Welcome2027!',
    defaultTheme: 'frost',
    supportsTheme: false,
    supportsTextCustom: true,
    buildToolParams: (headline, subline) => ({
      tplMode: 'wifi',
      tplSsid: headline,
      tplPass: subline,
    }),
    previewKind: 'qr-wifi',
  },
];

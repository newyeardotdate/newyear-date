import React, { useState } from 'react';
import { createSampleFileForKind } from '@/engines/sample-generator';
import { sniffFileMagicBytes } from '@/engines/magic-bytes';
import {
  RICH_TEMPLATES,
  TEMPLATE_THEMES,
  type RichTemplateSpec,
  type TemplateSuite,
  type TemplateThemeOption,
} from '@/registry/visual-templates';
import { useWorkspaceStore, type WorkspaceInputItem } from '@/state/workspace.store';

function renderTemplateArtwork(
  tpl: RichTemplateSpec,
  theme: TemplateThemeOption,
  headline: string,
  subline: string,
): React.ReactNode {
  const shortH = headline.slice(0, 26);
  const shortS = subline.slice(0, 32);

  switch (tpl.previewKind) {
    case 'launch-og':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <defs>
            <linearGradient id={`g-${tpl.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={theme.primary} />
              <stop offset="100%" stopColor={theme.secondary} />
            </linearGradient>
          </defs>
          <rect width="220" height="120" rx="10" fill={`url(#g-${tpl.id})`} />
          <rect x="14" y="13" width="192" height="94" rx="8" fill="#1D1D1F" stroke="rgba(255,255,255,0.18)" />
          <circle cx="25" cy="23" r="3" fill="#FF5F56" />
          <circle cx="35" cy="23" r="3" fill="#FFBD2E" />
          <circle cx="45" cy="23" r="3" fill="#27C93F" />
          <text x="110" y="54" fontSize="9.5" fontWeight="800" fill="#FFFFFF" textAnchor="middle">{shortH}</text>
          <text x="110" y="69" fontSize="6.5" fill="rgba(255,255,255,0.68)" textAnchor="middle">{shortS}</text>
          <rect x="75" y="79" width="70" height="16" rx="8" fill={theme.accent} />
          <text x="110" y="90" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">LAUNCH STUDIO</text>
        </svg>
      );

    case 'pitch-slide':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <defs>
            <linearGradient id={`g-${tpl.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={theme.primary} />
              <stop offset="100%" stopColor={theme.secondary} />
            </linearGradient>
          </defs>
          <rect width="220" height="120" rx="10" fill={`url(#g-${tpl.id})`} />
          <rect x="16" y="18" width="44" height="12" rx="6" fill="rgba(255,255,255,0.22)" />
          <text x="38" y="26.5" fontSize="5.8" fontWeight="700" fill={theme.ink} textAnchor="middle">PITCH DECK</text>
          <text x="16" y="54" fontSize="10" fontWeight="800" fill={theme.ink}>{shortH.slice(0, 22)}</text>
          <text x="16" y="69" fontSize="6.8" fill={theme.ink} opacity="0.8">{shortS}</text>
          <rect x="16" y="88" width="38" height="4" rx="2" fill={theme.ink} opacity="0.9" />
          <rect x="58" y="88" width="18" height="4" rx="2" fill={theme.ink} opacity="0.45" />
          <rect x="80" y="88" width="18" height="4" rx="2" fill={theme.ink} opacity="0.45" />
        </svg>
      );

    case 'ig-quote':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <defs>
            <linearGradient id={`g-${tpl.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={theme.primary} />
              <stop offset="100%" stopColor={theme.secondary} />
            </linearGradient>
          </defs>
          <rect width="220" height="120" rx="10" fill={`url(#g-${tpl.id})`} />
          <rect x="52" y="10" width="116" height="100" rx="12" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.28)" />
          <text x="110" y="34" fontSize="16" fontWeight="800" fill={theme.ink} textAnchor="middle">“</text>
          <text x="110" y="58" fontSize="7.6" fontStyle="italic" fontWeight="700" fill={theme.ink} textAnchor="middle">{shortH.slice(0, 24)}</text>
          <text x="110" y="86" fontSize="6" fill={theme.ink} opacity="0.8" textAnchor="middle">{shortS}</text>
        </svg>
      );

    case 'yt-thumb':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <defs>
            <linearGradient id={`g-${tpl.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={theme.primary} />
              <stop offset="100%" stopColor={theme.secondary} />
            </linearGradient>
          </defs>
          <rect width="220" height="120" rx="10" fill={`url(#g-${tpl.id})`} />
          <rect x="12" y="22" width="114" height="22" rx="5" fill="#1D1D1F" />
          <text x="69" y="36" fontSize="8" fontWeight="800" fill="#FFFFFF" textAnchor="middle">{shortH.slice(0, 18)}</text>
          <rect x="12" y="50" width="96" height="16" rx="4" fill="#FFFFFF" />
          <text x="60" y="61" fontSize="6.5" fontWeight="800" fill="#1D1D1F" textAnchor="middle">{shortS.slice(0, 20)}</text>
          <circle cx="170" cy="60" r="24" fill="rgba(29,29,31,0.75)" />
          <polygon points="164,50 182,60 164,70" fill="#FFFFFF" />
        </svg>
      );

    case 'photo-golden':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <defs>
            <linearGradient id="g-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="60%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#7C2D12" />
            </linearGradient>
          </defs>
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="44" y="8" width="132" height="104" rx="6" fill="#FFFFFF" stroke="#E4E4E7" />
          <rect x="52" y="15" width="116" height="72" rx="4" fill="url(#g-gold)" />
          <circle cx="136" cy="36" r="14" fill="#FEF08A" opacity="0.88" />
          <path d="M52 72 Q 95 48, 128 66 T 168 62 L 168 87 L 52 87 Z" fill="#451A03" opacity="0.65" />
          <text x="110" y="102" fontSize="7.2" fontStyle="italic" fontWeight="700" fill="#424245" textAnchor="middle">{shortH}</text>
        </svg>
      );

    case 'photo-noir':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <defs>
            <radialGradient id="g-noir" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stopColor="#71717A" />
              <stop offset="100%" stopColor="#09090B" />
            </radialGradient>
          </defs>
          <rect width="220" height="120" rx="10" fill="#18181B" />
          <rect x="14" y="12" width="192" height="96" rx="6" fill="url(#g-noir)" stroke="rgba(255,255,255,0.14)" />
          <circle cx="110" cy="52" r="24" fill="none" stroke="#E4E4E7" strokeWidth="1.5" opacity="0.7" />
          <text x="110" y="56" fontSize="8" fontWeight="700" fill="#FFFFFF" textAnchor="middle">{shortH.slice(0, 20)}</text>
          <text x="110" y="94" fontSize="6" fill="#A1A1AA" textAnchor="middle">{shortS}</text>
        </svg>
      );

    case 'word-sow':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="24" y="10" width="172" height="100" rx="6" fill="#FFFFFF" stroke="#E4E4E7" />
          <rect x="24" y="10" width="172" height="18" rx="6" fill="#1D1D1F" />
          <text x="34" y="22" fontSize="6.5" fontWeight="700" fill="#FFFFFF">PROPOSAL · SOW.DOCX</text>
          <rect x="34" y="36" width="110" height="6" rx="2" fill="#1D1D1F" />
          <rect x="34" y="47" width="146" height="4" rx="2" fill="#D4D4D8" />
          <rect x="34" y="55" width="132" height="4" rx="2" fill="#D4D4D8" />
          <rect x="34" y="67" width="152" height="22" rx="4" fill="#F4F4F5" stroke="#E4E4E7" />
          <text x="42" y="81" fontSize="6.5" fontWeight="700" fill="#1D1D1F">Phase 1–3 Scope &amp; Pricing</text>
          <text x="178" y="81" fontSize="7" fontWeight="800" fill="#B91C2B" textAnchor="end">$5,600</text>
          <rect x="136" y="93" width="50" height="12" rx="6" fill="#B91C2B" />
          <text x="161" y="101" fontSize="5.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">.DOCX / PDF</text>
        </svg>
      );

    case 'word-resume':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="18" y="12" width="184" height="96" rx="8" fill="#FFFFFF" stroke="#E4E4E7" />
          <circle cx="54" cy="58" r="24" fill="none" stroke="#E4E4E7" strokeWidth="6" />
          <circle cx="54" cy="58" r="24" fill="none" stroke="#B91C2B" strokeWidth="6" strokeDasharray="138 150" transform="rotate(-90 54 58)" />
          <text x="54" y="62" fontSize="11" fontWeight="800" fill="#1D1D1F" textAnchor="middle">95</text>
          <text x="94" y="38" fontSize="8" fontWeight="800" fill="#1D1D1F">ATS SCORE: READY</text>
          <rect x="94" y="48" width="90" height="5" rx="2" fill="#D4D4D8" />
          <rect x="94" y="59" width="76" height="5" rx="2" fill="#D4D4D8" />
          <rect x="94" y="74" width="54" height="14" rx="7" fill="#1D1D1F" />
          <text x="121" y="83" fontSize="6" fontWeight="700" fill="#FFFFFF" textAnchor="middle">IMPACT VERBS</text>
        </svg>
      );

    case 'word-invoice':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="22" y="10" width="176" height="100" rx="7" fill="#FFFFFF" stroke="#E4E4E7" />
          <rect x="34" y="20" width="52" height="12" rx="4" fill="#1D1D1F" />
          <text x="60" y="29" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">INVOICE</text>
          <text x="184" y="29" fontSize="7" fontWeight="700" fill="#6E6E73" textAnchor="end">#2027-108</text>
          <line x1="34" y1="40" x2="186" y2="40" stroke="#E4E4E7" />
          <rect x="34" y="48" width="90" height="5" rx="2" fill="#52525B" />
          <text x="184" y="53" fontSize="7" fontWeight="700" fill="#1D1D1F" textAnchor="end">$1,750</text>
          <rect x="34" y="61" width="76" height="5" rx="2" fill="#A1A1AA" />
          <text x="184" y="66" fontSize="7" fontWeight="700" fill="#1D1D1F" textAnchor="end">$700</text>
          <rect x="116" y="80" width="70" height="19" rx="5" fill="#B91C2B" />
          <text x="151" y="92" fontSize="8" fontWeight="800" fill="#FFFFFF" textAnchor="middle">DUE $2,450</text>
        </svg>
      );

    case 'pdf-nda':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="28" y="10" width="164" height="100" rx="6" fill="#FFFFFF" stroke="#E4E4E7" />
          <rect x="42" y="22" width="84" height="7" rx="2" fill="#1D1D1F" />
          <rect x="42" y="35" width="136" height="4" rx="2" fill="#D4D4D8" />
          <rect x="42" y="43" width="122" height="4" rx="2" fill="#D4D4D8" />
          <rect x="42" y="51" width="96" height="4" rx="2" fill="#FACC15" opacity="0.55" />
          <path d="M48 84 Q 64 66, 76 83 T 106 78 T 126 84" fill="none" stroke="#0A3D91" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="136" y="66" width="44" height="16" rx="4" fill="none" stroke="#B91C2B" strokeWidth="1.4" />
          <text x="158" y="77" fontSize="6.5" fontWeight="800" fill="#B91C2B" textAnchor="middle">SIGNED</text>
        </svg>
      );

    case 'pdf-redact':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#1D1D1F" />
          <rect x="30" y="12" width="160" height="96" rx="6" fill="#FFFFFF" />
          <rect x="44" y="24" width="70" height="6" rx="2" fill="#1D1D1F" />
          <rect x="44" y="38" width="132" height="10" rx="2" fill="#000000" />
          <rect x="44" y="54" width="96" height="5" rx="2" fill="#D4D4D8" />
          <rect x="44" y="65" width="110" height="10" rx="2" fill="#000000" />
          <rect x="114" y="85" width="64" height="14" rx="7" fill="#B91C2B" />
          <text x="146" y="94" fontSize="6" fontWeight="700" fill="#FFFFFF" textAnchor="middle">BURN-IN SAFE</text>
        </svg>
      );

    case 'data-saas':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#1D1D1F" />
          <text x="18" y="24" fontSize="8" fontWeight="700" fill="#FFFFFF">MRR Growth · Cohort</text>
          <text x="202" y="24" fontSize="8" fontWeight="800" fill="#F25F6C" textAnchor="end">+135%</text>
          <rect x="20" y="76" width="20" height="26" rx="4" fill="#52525B" />
          <rect x="50" y="66" width="20" height="36" rx="4" fill="#71717A" />
          <rect x="80" y="56" width="20" height="46" rx="4" fill="#A1A1AA" />
          <rect x="110" y="46" width="20" height="56" rx="4" fill="#E54857" />
          <rect x="140" y="38" width="20" height="64" rx="4" fill="#C81E2E" />
          <rect x="170" y="30" width="20" height="72" rx="4" fill="#B91C2B" />
        </svg>
      );

    case 'media-podcast':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="14" y="14" width="192" height="56" rx="8" fill="#FFFFFF" stroke="#E4E4E7" />
          {[24, 38, 58, 42, 68, 86, 52, 74, 48, 82, 62, 44, 70, 56, 36, 48, 28].map((h, i) => (
            <rect
              key={i}
              x={24 + i * 10}
              y={42 - h * 0.24}
              width="6"
              height={h * 0.48}
              rx="3"
              fill={i % 3 === 0 ? '#B91C2B' : '#1D1D1F'}
            />
          ))}
          <rect x="14" y="78" width="58" height="22" rx="11" fill="#1D1D1F" />
          <text x="43" y="92" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">EQ +5dB</text>
          <rect x="78" y="78" width="66" height="22" rx="11" fill="#B91C2B" />
          <text x="111" y="92" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">COMP ON</text>
          <rect x="150" y="78" width="56" height="22" rx="11" fill="#FFFFFF" stroke="#D4D4D8" />
          <text x="178" y="92" fontSize="6.5" fontWeight="700" fill="#1D1D1F" textAnchor="middle">.WAV/.MP3</text>
        </svg>
      );

    case 'qr-wifi':
      return (
        <svg viewBox="0 0 220 120" width="100%" height="114" aria-hidden="true">
          <rect width="220" height="120" rx="10" fill="#F5F5F7" />
          <rect x="18" y="14" width="184" height="92" rx="10" fill="#FFFFFF" stroke="#E4E4E7" />
          <rect x="30" y="26" width="64" height="64" rx="6" fill="#1D1D1F" />
          <rect x="36" y="32" width="18" height="18" rx="2" fill="#FFFFFF" />
          <rect x="40" y="36" width="10" height="10" fill="#1D1D1F" />
          <rect x="70" y="32" width="18" height="18" rx="2" fill="#FFFFFF" />
          <rect x="74" y="36" width="10" height="10" fill="#1D1D1F" />
          <rect x="36" y="66" width="18" height="18" rx="2" fill="#FFFFFF" />
          <rect x="40" y="70" width="10" height="10" fill="#1D1D1F" />
          <rect x="64" y="62" width="8" height="8" fill="#B91C2B" />
          <rect x="76" y="72" width="10" height="10" fill="#FFFFFF" />
          <text x="108" y="42" fontSize="9" fontWeight="800" fill="#1D1D1F">SCAN TO JOIN</text>
          <text x="108" y="56" fontSize="7" fill="#6E6E73">SSID: {shortH.slice(0, 14)}</text>
          <rect x="108" y="68" width="54" height="16" rx="8" fill="#B91C2B" />
          <text x="135" y="79" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">WPA2 SVG</text>
        </svg>
      );
  }
}

export const VisualTemplatesShowcase: React.FC = () => {
  const [suite, setSuite] = useState<TemplateSuite>('all');
  const [customizingId, setCustomizingId] = useState<string | null>(null);
  const [customHeadline, setCustomHeadline] = useState('');
  const [customSubline, setCustomSubline] = useState('');
  const [customThemeId, setCustomThemeId] = useState<TemplateThemeOption['id']>('crimson');

  const addInputItems = useWorkspaceStore((s) => s.addInputItems);
  const setPrefillInputText = useWorkspaceStore((s) => s.setPrefillInputText);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const pushToast = useWorkspaceStore((s) => s.pushToast);

  const visible = RICH_TEMPLATES.filter((t) => suite === 'all' || t.suite === suite);
  const activeCustomTpl = RICH_TEMPLATES.find((t) => t.id === customizingId) ?? null;

  const openCustomizer = (tpl: RichTemplateSpec) => {
    setCustomizingId(tpl.id);
    setCustomHeadline(tpl.defaultHeadline);
    setCustomSubline(tpl.defaultSubline);
    setCustomThemeId(tpl.defaultTheme);
  };

  const launchTemplate = async (
    tpl: RichTemplateSpec,
    headline = tpl.defaultHeadline,
    subline = tpl.defaultSubline,
    themeId = tpl.defaultTheme,
  ) => {
    const theme = TEMPLATE_THEMES.find((x) => x.id === themeId) ?? TEMPLATE_THEMES[0];
    if (tpl.sampleKind) {
      const file = await createSampleFileForKind(tpl.sampleKind);
      const sniff = await sniffFileMagicBytes(file);
      const item: WorkspaceInputItem = {
        id: `tpl-sample-${Date.now()}`,
        name: file.name,
        source: 'file',
        file,
        sniff,
        status: 'ready',
        progress: 0,
      };
      addInputItems([item]);
    }
    if (tpl.buildPrefillText) {
      setPrefillInputText(tpl.buildPrefillText(headline, subline));
    }
    const params = tpl.buildToolParams ? tpl.buildToolParams(headline, subline, theme) : undefined;
    selectTool(tpl.toolId, params);
    setCustomizingId(null);
    pushToast(`Template loaded: ${tpl.title}`, 'Customize layers, colors, or export locally.');
  };

  return (
    <section aria-label="Popular visual templates" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Studio Template Library
          </span>
          <span className="font-cursive" style={{ fontSize: '1.04rem' }}>
            Canva · Slides · Word · Google Photos
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {(
            [
              ['all', 'All (14)'],
              ['canva', 'Canva Social'],
              ['slides', 'Slides & Decks'],
              ['photos', 'Photos Presets'],
              ['word', 'Word & Business'],
              ['pdf_data', 'PDF, Data & Audio'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={suite === id ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 26, fontSize: '0.71rem', padding: '0 9px' }}
              onClick={() => setSuite(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Template Customizer Panel (Canva / Word Quick-Start Bar) */}
      {activeCustomTpl && (
        <div
          role="region"
          aria-label="Customize template before launching"
          style={{
            padding: 12,
            borderRadius: 14,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-card)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <div style={{ width: 190, flexShrink: 0 }}>
            {renderTemplateArtwork(
              activeCustomTpl,
              TEMPLATE_THEMES.find((x) => x.id === customThemeId) ?? TEMPLATE_THEMES[0],
              customHeadline || activeCustomTpl.defaultHeadline,
              customSubline || activeCustomTpl.defaultSubline,
            )}
          </div>
          <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ fontSize: '0.86rem' }}>Customize: {activeCustomTpl.title}</strong>
              <button
                type="button"
                className="pill-btn"
                style={{ height: 24, fontSize: '0.7rem', padding: '0 8px' }}
                onClick={() => setCustomizingId(null)}
              >
                Close
              </button>
            </div>
            {activeCustomTpl.supportsTextCustom && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                <input
                  type="text"
                  value={customHeadline}
                  onChange={(e) => setCustomHeadline(e.target.value)}
                  placeholder="Headline / Title..."
                  aria-label="Template headline"
                  style={{ padding: '6px 9px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}
                />
                <input
                  type="text"
                  value={customSubline}
                  onChange={(e) => setCustomSubline(e.target.value)}
                  placeholder="Subtitle / Brand..."
                  aria-label="Template subtitle"
                  style={{ padding: '6px 9px', borderRadius: 7, background: 'var(--bg-canvas)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}
                />
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              {activeCustomTpl.supportsTheme && (
                <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>Palette:</span>
                  {TEMPLATE_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      title={th.label}
                      aria-label={th.label}
                      onClick={() => setCustomThemeId(th.id)}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 999,
                        background: `linear-gradient(135deg, ${th.primary}, ${th.secondary})`,
                        border: customThemeId === th.id ? '2px solid var(--accent)' : '1px solid var(--border-strong)',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
              )}
              <button
                type="button"
                className="pill-btn-primary"
                style={{ height: 30, fontSize: '0.76rem', padding: '0 14px', marginLeft: 'auto' }}
                onClick={() =>
                  void launchTemplate(
                    activeCustomTpl,
                    customHeadline || activeCustomTpl.defaultHeadline,
                    customSubline || activeCustomTpl.defaultSubline,
                    customThemeId,
                  )
                }
              >
                Open in Studio →
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="templates-showcase-grid">
        {visible.map((tpl) => {
          const defaultTh = TEMPLATE_THEMES.find((x) => x.id === tpl.defaultTheme) ?? TEMPLATE_THEMES[0];
          return (
            <div key={tpl.id} className="template-visual-card">
              <div
                className="template-preview-canvas"
                role="button"
                tabIndex={0}
                onClick={() => void launchTemplate(tpl)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void launchTemplate(tpl);
                  }
                }}
              >
                {renderTemplateArtwork(tpl, defaultTh, tpl.defaultHeadline, tpl.defaultSubline)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'left', padding: '8px 4px 2px', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{tpl.title}</span>
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.35, flex: 1 }}>
                  {tpl.subtitle}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 }}>
                  <span className="mono" style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                    {tpl.badge}
                  </span>
                  <div style={{ display: 'inline-flex', gap: 5 }}>
                    {(tpl.supportsTheme || tpl.supportsTextCustom) && (
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ height: 24, fontSize: '0.68rem', padding: '0 8px' }}
                        onClick={() => openCustomizer(tpl)}
                      >
                        Customize
                      </button>
                    )}
                    <button
                      type="button"
                      className="pill-btn-primary"
                      style={{ height: 24, fontSize: '0.68rem', padding: '0 9px' }}
                      onClick={() => void launchTemplate(tpl)}
                    >
                      Use →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

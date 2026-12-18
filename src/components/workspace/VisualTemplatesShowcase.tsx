import React, { useState } from 'react';
import { createSampleFileForKind } from '@/engines/sample-generator';
import { sniffFileMagicBytes } from '@/engines/magic-bytes';
import { useWorkspaceStore, type WorkspaceInputItem } from '@/state/workspace.store';

type TemplateGroup = 'all' | 'design' | 'pdf_docs' | 'data_media' | 'dev_qr';

interface VisualTemplateItem {
  id: string;
  group: Exclude<TemplateGroup, 'all'>;
  title: string;
  subtitle: string;
  badge: string;
  toolId: string;
  sampleKind?: 'pdf' | 'image' | 'csv';
  prefillText?: string;
  renderPreview: () => React.ReactNode;
}

const TEMPLATES: VisualTemplateItem[] = [
  {
    id: 'tpl-2027-launch-og',
    group: 'design',
    title: '2027 Product Launch Card',
    subtitle: 'MacOS frame, crimson gradient, tone curve & 1200×630 PNG export',
    badge: 'Canvas · PhotoQuill',
    toolId: 'photo-editor',
    sampleKind: 'image',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <defs>
          <linearGradient id="ny-tpl-og" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#141416" />
            <stop offset="55%" stopColor="#2C2C32" />
            <stop offset="100%" stopColor="#8E111D" />
          </linearGradient>
        </defs>
        <rect width="220" height="118" rx="10" fill="url(#ny-tpl-og)" />
        <rect x="16" y="14" width="188" height="90" rx="8" fill="#1D1D1F" stroke="rgba(255,255,255,0.16)" />
        <circle cx="27" cy="24" r="3" fill="#FF5F56" />
        <circle cx="37" cy="24" r="3" fill="#FFBD2E" />
        <circle cx="47" cy="24" r="3" fill="#27C93F" />
        <rect x="28" y="38" width="94" height="10" rx="3" fill="#FFFFFF" />
        <rect x="28" y="54" width="136" height="6" rx="3" fill="rgba(255,255,255,0.45)" />
        <rect x="28" y="72" width="66" height="16" rx="8" fill="#B91C2B" />
        <text x="61" y="83" fontSize="7" fontWeight="700" fill="#FFFFFF" textAnchor="middle">SHIP 2027</text>
      </svg>
    ),
  },
  {
    id: 'tpl-nda-sign',
    group: 'pdf_docs',
    title: 'NDA Contract E-Signature',
    subtitle: 'Draw or type crisp ink signatures & stamp all PDF pages in 1 click',
    badge: 'PDF Visual Studio',
    toolId: 'pdf-sign',
    sampleKind: 'pdf',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#F5F5F7" />
        <rect x="28" y="10" width="164" height="98" rx="6" fill="#FFFFFF" stroke="#E4E4E7" />
        <rect x="42" y="22" width="84" height="7" rx="2" fill="#1D1D1F" />
        <rect x="42" y="35" width="136" height="4" rx="2" fill="#D4D4D8" />
        <rect x="42" y="43" width="122" height="4" rx="2" fill="#D4D4D8" />
        <rect x="42" y="51" width="96" height="4" rx="2" fill="#FACC15" opacity="0.55" />
        <path d="M48 84 Q 64 66, 76 83 T 106 78 T 126 84" fill="none" stroke="#0A3D91" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="136" y="66" width="44" height="16" rx="4" fill="none" stroke="#B91C2B" strokeWidth="1.4" />
        <text x="158" y="77" fontSize="6.5" fontWeight="800" fill="#B91C2B" textAnchor="middle">SIGNED</text>
      </svg>
    ),
  },
  {
    id: 'tpl-freelance-invoice',
    group: 'pdf_docs',
    title: 'Client Branded Invoice',
    subtitle: 'Multi-currency itemized billing with discount, tax & .docx / PDF export',
    badge: 'Business Suite',
    toolId: 'invoice-generator',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#F5F5F7" />
        <rect x="22" y="10" width="176" height="98" rx="7" fill="#FFFFFF" stroke="#E4E4E7" />
        <rect x="34" y="20" width="52" height="12" rx="4" fill="#1D1D1F" />
        <text x="60" y="29" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">INVOICE</text>
        <text x="184" y="29" fontSize="7" fontWeight="700" fill="#6E6E73" textAnchor="end">#2027-04</text>
        <line x1="34" y1="40" x2="186" y2="40" stroke="#E4E4E7" />
        <rect x="34" y="48" width="90" height="5" rx="2" fill="#52525B" />
        <text x="184" y="53" fontSize="7" fontWeight="700" fill="#1D1D1F" textAnchor="end">$1,750</text>
        <rect x="34" y="61" width="76" height="5" rx="2" fill="#A1A1AA" />
        <text x="184" y="66" fontSize="7" fontWeight="700" fill="#1D1D1F" textAnchor="end">$700</text>
        <rect x="116" y="79" width="70" height="19" rx="5" fill="#B91C2B" />
        <text x="151" y="91" fontSize="8" fontWeight="800" fill="#FFFFFF" textAnchor="middle">DUE $2,450</text>
      </svg>
    ),
  },
  {
    id: 'tpl-saas-metrics-csv',
    group: 'data_media',
    title: 'SaaS MRR & Churn Profiler',
    subtitle: 'Sortable CSV table, missing-cell health report, stats & bar chart',
    badge: 'Spreadsheet & Charts',
    toolId: 'csv-chart',
    prefillText:
      'month,mrr_usd,active_teams,churn_pct,net_new\n2026-08,14200,118,2.1,2100\n2026-09,16850,141,1.8,2650\n2026-10,19400,164,1.6,2550\n2026-11,22900,196,1.4,3500\n2026-12,27600,238,1.1,4700',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#1D1D1F" />
        <text x="18" y="24" fontSize="8" fontWeight="700" fill="#FFFFFF">MRR Growth · Q4</text>
        <text x="202" y="24" fontSize="8" fontWeight="800" fill="#F25F6C" textAnchor="end">+94%</text>
        <rect x="24" y="74" width="22" height="26" rx="4" fill="#52525B" />
        <rect x="58" y="64" width="22" height="36" rx="4" fill="#71717A" />
        <rect x="92" y="54" width="22" height="46" rx="4" fill="#A1A1AA" />
        <rect x="126" y="42" width="22" height="58" rx="4" fill="#E54857" />
        <rect x="160" y="32" width="22" height="68" rx="4" fill="#B91C2B" />
      </svg>
    ),
  },
  {
    id: 'tpl-podcast-master',
    group: 'data_media',
    title: 'Podcast Voice Mastering',
    subtitle: '48-band spectrum analyzer, 3-band EQ, compressor & silence trim',
    badge: 'Media Timeline',
    toolId: 'audio-trimmer',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#F5F5F7" />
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
    ),
  },
  {
    id: 'tpl-wifi-qr',
    group: 'dev_qr',
    title: 'Guest Wi-Fi QR Pass',
    subtitle: 'RFC-escaped WPA2 Wi-Fi QR matrix with instant vector SVG export',
    badge: 'QR & Dev Studio',
    toolId: 'qr-generator',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#F5F5F7" />
        <rect x="18" y="14" width="184" height="90" rx="10" fill="#FFFFFF" stroke="#E4E4E7" />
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
        <text x="108" y="56" fontSize="7" fill="#6E6E73">SSID: Studio_Guest</text>
        <rect x="108" y="68" width="54" height="16" rx="8" fill="#B91C2B" />
        <text x="135" y="79" fontSize="6.5" fontWeight="700" fill="#FFFFFF" textAnchor="middle">WPA2 SVG</text>
      </svg>
    ),
  },
  {
    id: 'tpl-ats-resume',
    group: 'pdf_docs',
    title: 'Senior Resume ATS Audit',
    subtitle: 'Score action verbs, metrics, readability & export clean .docx / PDF',
    badge: 'Career & Docs',
    toolId: 'ats-resume-checker',
    prefillText:
      '# Jordan Lee — Senior Full-Stack Engineer\n\n- Led architecture of client-side WebGPU document platform serving 120K monthly sessions with 0% server compute cost.\n- Reduced PDF merge latency by 64% using zero-copy ArrayBuffer pipelines in Web Workers.\n- Shipped accessible design system improving mobile task completion by 38% across iOS and Android.',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#F5F5F7" />
        <rect x="18" y="12" width="184" height="94" rx="8" fill="#FFFFFF" stroke="#E4E4E7" />
        <circle cx="54" cy="58" r="24" fill="none" stroke="#E4E4E7" strokeWidth="6" />
        <circle cx="54" cy="58" r="24" fill="none" stroke="#B91C2B" strokeWidth="6" strokeDasharray="136 150" transform="rotate(-90 54 58)" />
        <text x="54" y="62" fontSize="11" fontWeight="800" fill="#1D1D1F" textAnchor="middle">94</text>
        <text x="94" y="38" fontSize="8" fontWeight="800" fill="#1D1D1F">ATS SCORE: STRONG</text>
        <rect x="94" y="48" width="90" height="5" rx="2" fill="#D4D4D8" />
        <rect x="94" y="59" width="76" height="5" rx="2" fill="#D4D4D8" />
        <rect x="94" y="74" width="44" height="14" rx="7" fill="#1D1D1F" />
        <text x="116" y="83" fontSize="6" fontWeight="700" fill="#FFFFFF" textAnchor="middle">3 METRICS</text>
      </svg>
    ),
  },
  {
    id: 'tpl-pdf-burn-redact',
    group: 'pdf_docs',
    title: 'Legal Burn-In Redaction',
    subtitle: 'Permanently flatten redacted pages to pixels — zero hidden text remains',
    badge: 'Security · PDF',
    toolId: 'pdf-redact',
    sampleKind: 'pdf',
    renderPreview: () => (
      <svg viewBox="0 0 220 118" width="100%" height="112" aria-hidden="true">
        <rect width="220" height="118" rx="10" fill="#1D1D1F" />
        <rect x="30" y="12" width="160" height="94" rx="6" fill="#FFFFFF" />
        <rect x="44" y="24" width="70" height="6" rx="2" fill="#1D1D1F" />
        <rect x="44" y="38" width="132" height="10" rx="2" fill="#000000" />
        <rect x="44" y="54" width="96" height="5" rx="2" fill="#D4D4D8" />
        <rect x="44" y="65" width="110" height="10" rx="2" fill="#000000" />
        <rect x="114" y="84" width="64" height="14" rx="7" fill="#B91C2B" />
        <text x="146" y="93" fontSize="6" fontWeight="700" fill="#FFFFFF" textAnchor="middle">BURN-IN SAFE</text>
      </svg>
    ),
  },
];

export const VisualTemplatesShowcase: React.FC = () => {
  const [group, setGroup] = useState<TemplateGroup>('all');
  const addInputItems = useWorkspaceStore((s) => s.addInputItems);
  const setPrefillInputText = useWorkspaceStore((s) => s.setPrefillInputText);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const pushToast = useWorkspaceStore((s) => s.pushToast);

  const visible = TEMPLATES.filter((t) => group === 'all' || t.group === group);

  const launchTemplate = async (tpl: VisualTemplateItem) => {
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
    if (tpl.prefillText) {
      setPrefillInputText(tpl.prefillText);
    }
    selectTool(tpl.toolId);
    pushToast(`Template loaded: ${tpl.title}`, 'Customize fields or export locally in 1 click.');
  };

  return (
    <section aria-label="Popular visual templates" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Popular Visual Templates
          </span>
          <span className="font-cursive" style={{ fontSize: '1.04rem' }}>
            pre-filled real examples
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {(
            [
              ['all', 'All'],
              ['design', 'Design'],
              ['pdf_docs', 'PDF & Docs'],
              ['data_media', 'Data & Audio'],
              ['dev_qr', 'QR & Dev'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={group === id ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 26, fontSize: '0.71rem', padding: '0 9px' }}
              onClick={() => setGroup(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="templates-showcase-grid">
        {visible.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            className="template-visual-card"
            onClick={() => void launchTemplate(tpl)}
          >
            <div className="template-preview-canvas">{tpl.renderPreview()}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, textAlign: 'left', padding: '8px 4px 2px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{tpl.title}</span>
                <span className="mono" style={{ fontSize: '0.64rem', color: 'var(--crimson-text)', fontWeight: 700 }}>
                  Use →
                </span>
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                {tpl.subtitle}
              </span>
              <span className="mono" style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {tpl.badge}
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

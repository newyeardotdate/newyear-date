import React, { useEffect, useMemo, useState } from 'react';
import { formatWifiQrString, generateQrSvg } from '@/engines/dev-data-engine';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';

type StudioPane = 'calculator' | 'date' | 'converter' | 'timer' | 'css' | 'crypto' | 'barcode';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').padEnd(6, '0');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function wcagContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function gcdNum(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function decodeB64UrlJson(seg: string): unknown {
  const b64 = seg.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(seg.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function explainCronExpr(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return 'Enter a 5-field cron expression (e.g. "0 9 * * 1-5").';
  const [min, hr, dom, mon, dow] = parts;
  const dowDesc =
    dow === '*'
      ? 'every day'
      : dow === '1-5'
        ? 'Monday through Friday'
        : dow === '0,6'
          ? 'weekends'
          : `day-of-week (${dow})`;
  const timeDesc =
    hr === '*' && min === '*'
      ? 'every minute'
      : min.startsWith('*/')
        ? `every ${min.slice(2)} minutes`
        : min === '*'
          ? `every minute during hour ${hr.padStart(2, '0')}`
          : hr === '*'
            ? `at minute ${min.padStart(2, '0')} past every hour`
            : `at ${hr.padStart(2, '0')}:${min.padStart(2, '0')}`;
  const dateDesc = dom === '*' && mon === '*' ? '' : ` (day ${dom}, month ${mon})`;
  return `Runs ${timeDesc} on ${dowDesc}${dateDesc}.`;
}

interface InteractiveCalcAndDevStudioProps {
  tool: ToolManifest;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

function resolveInitialPane(slug: string): StudioPane {
  if (
    slug.includes('date') ||
    slug.includes('working-days') ||
    slug.includes('add-days') ||
    slug.includes('timezone') ||
    slug.includes('relative-time') ||
    slug.includes('week-') ||
    slug.includes('iso-')
  ) {
    return 'date';
  }
  if (slug.includes('stopwatch') || slug.includes('timer') || slug.includes('pomodoro') || slug.includes('countdown') || slug.includes('clock') || slug.includes('dice') || slug.includes('random-') || slug.includes('keyboard')) {
    return 'timer';
  }
  if (slug.includes('gradient') || slug.includes('shadow') || slug.includes('border-radius') || slug.includes('contrast') || slug.includes('tailwind') || slug.includes('glassmorphism') || slug.includes('neumorphism') || slug.includes('brutalism') || slug.includes('css-') || slug.includes('type-scale') || slug.includes('font-') || slug.includes('clamp') || slug.includes('px-to-rem') || slug.includes('golden-ratio') || slug.includes('viewport') || slug.includes('grid-calc') || slug.includes('spacing') || slug.includes('color-tools') || slug.includes('aspect') || slug.includes('dpi')) {
    return 'css';
  }
  if (slug.includes('barcode') || slug.includes('wifi-qr') || slug.includes('vcard-qr') || slug.includes('qr-')) {
    return 'barcode';
  }
  if (slug.includes('totp') || slug.includes('key-pair') || slug.includes('ssh-key') || slug.includes('rsa-key') || slug.includes('encrypt-text') || slug.includes('decrypt-text') || slug.includes('passphrase') || slug.includes('chmod') || slug.includes('cidr') || slug.includes('subnet') || slug.includes('ipv6') || slug.includes('regex') || slug.includes('curl') || slug.includes('fetch') || slug.includes('axios') || slug.includes('http') || slug.includes('git') || slug.includes('jwt') || slug.includes('env-')) {
    return 'crypto';
  }
  if (slug.includes('converter') || slug.includes('unit') || slug.includes('length') || slug.includes('weight') || slug.includes('temp') || slug.includes('speed') || slug.includes('area') || slug.includes('volume') || slug.includes('bytes') || slug.includes('roman') || slug.includes('base') || slug.includes('timezone') || slug.includes('date-diff') || slug.includes('working-days') || slug.includes('add-days') || slug.includes('words') || slug.includes('week-') || slug.includes('relative-time') || slug.includes('iso-')) {
    return 'converter';
  }
  return 'calculator';
}

const LENGTH_M: Record<string, number> = { m: 1, km: 1000, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048, mi: 1609.344 };
const WEIGHT_KG: Record<string, number> = { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.02834952 };

export const InteractiveCalcAndDevStudio: React.FC<InteractiveCalcAndDevStudioProps> = ({
  tool,
  onSuccess,
}) => {
  const [pane, setPane] = useState<StudioPane>(() => resolveInitialPane(tool.slug));

  // Finance / Health / Math Inputs
  const [valA, setValA] = useState(10000);
  const [valB, setValB] = useState(8.5);
  const [valC, setValC] = useState(24);
  const [calcKind, setCalcKind] = useState<'loan' | 'bmi' | 'roi' | 'compound' | 'percent'>(() =>
    tool.slug.includes('bmi') || tool.slug.includes('calorie')
      ? 'bmi'
      : tool.slug.includes('compound') || tool.slug.includes('sip') || tool.slug.includes('cagr') || tool.slug.includes('rule-of-72') || tool.slug.includes('inflation')
        ? 'compound'
        : tool.slug.includes('roi') || tool.slug.includes('margin') || tool.slug.includes('markup') || tool.slug.includes('vat') || tool.slug.includes('discount') || tool.slug.includes('tip') || tool.slug.includes('roas') || tool.slug.includes('ctr') || tool.slug.includes('cpm')
          ? 'roi'
          : tool.slug.includes('percent')
            ? 'percent'
            : 'loan',
  );

  // Converter Inputs
  const [convInput, setConvInput] = useState(100);
  const [convFamily, setConvFamily] = useState<'length' | 'weight' | 'temp' | 'bytes' | 'base'>(() =>
    tool.slug.includes('weight')
      ? 'weight'
      : tool.slug.includes('temp')
        ? 'temp'
        : tool.slug.includes('bytes')
          ? 'bytes'
          : tool.slug.includes('base') || tool.slug.includes('roman')
            ? 'base'
            : 'length',
  );
  const [fromUnit, setFromUnit] = useState('m');
  const [toUnit, setToUnit] = useState('ft');

  // Timer / Randomizer / Keyboard state
  const [elapsedMs, setElapsedMs] = useState(0);
  const [timerOn, setTimerOn] = useState(false);
  const [lastKey, setLastKey] = useState('Press any key');
  const [diceVal, setDiceVal] = useState(6);

  // CSS Visual Generator & Aspect Ratio state
  const [cssBgA, setCssBgA] = useState('#B91C2B');
  const [cssBgB, setCssBgB] = useState('#1D1D1F');
  const [cssRadius, setCssRadius] = useState(18);
  const [cssBlur, setCssBlur] = useState(18);
  const [cssTextCol, setCssTextCol] = useState('#FFFFFF');
  const [shadowY, setShadowY] = useState(14);
  const [shadowBlur, setShadowBlur] = useState(32);
  const [aspectW, setAspectW] = useState(1920);
  const [aspectH, setAspectH] = useState(1080);

  // Date & Timezone Toolkit state
  const [startDate, setStartDate] = useState('2026-12-18');
  const [endDate, setEndDate] = useState('2027-01-01');
  const [daysOffset, setDaysOffset] = useState(30);

  // Crypto / Dev / RegEx state
  const [devInput, setDevInput] = useState('user@newyear.date\nhello@example.org');
  const [regexPat, setRegexPat] = useState('[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}');
  const [cryptoOut, setCryptoOut] = useState('');
  const [chmodBits, setChmodBits] = useState({ ur: true, uw: true, ux: false, gr: true, gw: false, gx: false, or: true, ow: false, ox: false });

  // QR / Barcode state
  const [qrMode, setQrMode] = useState<'text' | 'wifi'>('text');
  const [qrInput, setQrInput] = useState('https://newyear.date');
  const [wifiSsid, setWifiSsid] = useState('MyStudioWiFi');
  const [wifiPass, setWifiPass] = useState('Passphrase2027');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [qrSvg, setQrSvg] = useState('');
  const [cronInput, setCronInput] = useState('0 9 * * 1-5');

  useEffect(() => {
    setPane(resolveInitialPane(tool.slug));
  }, [tool.slug]);

  const toolParams = useWorkspaceStore((s) => s.toolParams);
  useEffect(() => {
    if (toolParams?.tplMode === 'wifi') {
      const s = typeof toolParams.tplSsid === 'string' ? toolParams.tplSsid : 'Studio_Guest_5G';
      const p = typeof toolParams.tplPass === 'string' ? toolParams.tplPass : 'Welcome2027!';
      setPane('barcode');
      setQrMode('wifi');
      setWifiSsid(s);
      setWifiPass(p);
      setQrInput(formatWifiQrString(s, p, 'WPA'));
    }
  }, [toolParams]);

  useEffect(() => {
    if (!timerOn) return;
    const startTs = performance.now() - elapsedMs;
    const t = setInterval(() => setElapsedMs(Math.max(0, Math.round(performance.now() - startTs))), 50);
    return () => clearInterval(t);
  }, [timerOn]);

  useEffect(() => {
    if (pane !== 'timer') return;
    const onKey = (e: KeyboardEvent) => {
      if (tool.slug.includes('keyboard')) {
        setLastKey(`${e.key} (code: ${e.code})`);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pane, tool.slug]);

  useEffect(() => {
    if (pane !== 'barcode') return;
    void generateQrSvg(qrInput || 'https://newyear.date').then(setQrSvg).catch(() => {});
  }, [pane, qrInput]);

  const calcResult = useMemo(() => {
    if (calcKind === 'bmi') {
      const kg = Math.max(1, valA);
      const cm = Math.max(1, valC);
      const bmi = kg / ((cm / 100) ** 2);
      const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy Weight' : bmi < 30 ? 'Overweight' : 'Obese Range';
      return { primary: `BMI ${bmi.toFixed(1)}`, detail: `${cat} (${kg} kg / ${cm} cm)`, principalPct: 0 };
    }
    if (calcKind === 'compound') {
      const years = Math.max(0.083, valC / 12);
      const amt = valA * Math.pow(1 + valB / 100, years);
      const principalPct = amt > 0 ? Math.max(1, Math.min(99, Math.round((valA / amt) * 100))) : 50;
      return {
        primary: `$${amt.toFixed(2)}`,
        detail: `Initial $${valA.toFixed(0)} at ${valB}% over ${years.toFixed(1)} yrs (+$${(amt - valA).toFixed(2)} growth)`,
        principalPct,
      };
    }
    if (calcKind === 'roi') {
      const cost = valA;
      const rev = valB;
      const profit = rev - cost;
      const roi = cost > 0 ? (profit / cost) * 100 : 0;
      return { primary: `${roi.toFixed(1)}% ROI`, detail: `Net Profit: $${profit.toFixed(2)} (Cost $${cost} → Return $${rev.toFixed(2)})`, principalPct: 0 };
    }
    if (calcKind === 'percent') {
      const res = (valB / 100) * valA;
      return { primary: `${res.toFixed(2)}`, detail: `${valB}% of ${valA}`, principalPct: 0 };
    }
    // Loan / EMI
    const r = valB / 100 / 12;
    const months = Math.max(1, valC);
    const emi = r === 0 ? valA / months : (valA * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
    const total = emi * months;
    const principalPct = total > 0 ? Math.max(1, Math.min(99, Math.round((valA / total) * 100))) : 50;
    return {
      primary: `$${emi.toFixed(2)} / mo`,
      detail: `Total Paid: $${total.toFixed(2)} · Interest: $${(total - valA).toFixed(2)}`,
      principalPct,
    };
  }, [calcKind, valA, valB, valC]);

  const convertedText = useMemo(() => {
    if (convFamily === 'temp') {
      const c = convInput;
      return `${c} °C = ${((c * 9) / 5 + 32).toFixed(2)} °F = ${(c + 273.15).toFixed(2)} K`;
    }
    if (convFamily === 'bytes') {
      const b = convInput;
      return `${b} MB = ${(b * 1024).toFixed(0)} KB = ${(b / 1024).toFixed(3)} GB`;
    }
    if (convFamily === 'base') {
      const n = Math.max(0, Math.floor(convInput));
      return `DEC ${n} · HEX 0x${n.toString(16).toUpperCase()} · BIN ${n.toString(2)}`;
    }
    const table = convFamily === 'weight' ? WEIGHT_KG : LENGTH_M;
    const f = table[fromUnit] ?? 1;
    const t = table[toUnit] ?? 1;
    return `${convInput} ${fromUnit} = ${((convInput * f) / t).toFixed(4)} ${toUnit}`;
  }, [convFamily, convInput, fromUnit, toUnit]);

  const chmodValue = useMemo(() => {
    const u = (chmodBits.ur ? 4 : 0) + (chmodBits.uw ? 2 : 0) + (chmodBits.ux ? 1 : 0);
    const g = (chmodBits.gr ? 4 : 0) + (chmodBits.gw ? 2 : 0) + (chmodBits.gx ? 1 : 0);
    const o = (chmodBits.or ? 4 : 0) + (chmodBits.ow ? 2 : 0) + (chmodBits.ox ? 1 : 0);
    return `chmod ${u}${g}${o}`;
  }, [chmodBits]);

  const generateWebCryptoKeys = async () => {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const spki = await crypto.subtle.exportKey('spki', kp.publicKey);
    const b64 = btoa(String.fromCharCode(...new Uint8Array(spki)));
    const pem = `-----BEGIN PUBLIC KEY-----\n${b64.match(/.{1,64}/g)?.join('\n')}\n-----END PUBLIC KEY-----`;
    setCryptoOut(pem);
    onSuccess({ msg: 'Generated ECDSA P-256 public key locally via WebCrypto.', inputBytes: 64, outputBytes: pem.length, fileHash: `${tool.id}-key` });
  };

  const runRegexTest = () => {
    try {
      const rx = new RegExp(regexPat, 'gi');
      const matches = [...devInput.matchAll(rx)].map((m) => m[0]);
      setCryptoOut(matches.length > 0 ? `Matched (${matches.length}):\n${matches.join('\n')}` : 'No matches found.');
    } catch (e) {
      setCryptoOut(e instanceof Error ? e.message : 'Invalid regular expression');
    }
  };

  const dateStats = useMemo(() => {
    const a = new Date(`${startDate}T00:00:00`);
    const b = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
      return { totalDays: 0, workDays: 0, weekendDays: 0, addedDate: '' };
    }
    const diffMs = b.getTime() - a.getTime();
    const totalDays = Math.round(diffMs / 86400000);
    const dir = totalDays >= 0 ? 1 : -1;
    let workDays = 0;
    let weekendDays = 0;
    for (let i = 0; i < Math.abs(totalDays); i++) {
      const cur = new Date(a.getTime() + dir * i * 86400000);
      const day = cur.getDay();
      if (day === 0 || day === 6) weekendDays++;
      else workDays++;
    }
    const shifted = new Date(a.getTime() + daysOffset * 86400000);
    const y = shifted.getFullYear();
    const m = String(shifted.getMonth() + 1).padStart(2, '0');
    const d = String(shifted.getDate()).padStart(2, '0');
    const addedDate = `${y}-${m}-${d}`;
    return { totalDays, workDays, weekendDays, addedDate };
  }, [startDate, endDate, daysOffset]);

  const contrastRatio = useMemo(() => wcagContrastRatio(cssBgA, cssTextCol), [cssBgA, cssTextCol]);

  const aspectRatioText = useMemo(() => {
    const g = gcdNum(aspectW, aspectH);
    return `${Math.round(aspectW / g)}:${Math.round(aspectH / g)}`;
  }, [aspectW, aspectH]);

  const decodeJwtInput = () => {
    const token = devInput.trim().split(/\s+/)[0] || '';
    const parts = token.split('.');
    if (parts.length < 2) {
      setCryptoOut('Paste a 3-part JWT (header.payload.signature) into the box below to inspect.');
      return;
    }
    try {
      const header = decodeB64UrlJson(parts[0]);
      const payload = decodeB64UrlJson(parts[1]) as Record<string, unknown>;
      const exp = typeof payload.exp === 'number' ? payload.exp : null;
      const expStatus = exp !== null ? (exp * 1000 > Date.now() ? `VALID (expires ${new Date(exp * 1000).toLocaleString()})` : `EXPIRED (${new Date(exp * 1000).toLocaleString()})`) : 'No exp claim';
      setCryptoOut(`JWT Status: ${expStatus}\nHeader: ${JSON.stringify(header, null, 2)}\nPayload: ${JSON.stringify(payload, null, 2)}`);
    } catch {
      setCryptoOut('Could not Base64URL-decode JWT header/payload.');
    }
  };

  const generatedCssCode = `background: linear-gradient(135deg, ${cssBgA}, ${cssBgB});\nborder-radius: ${cssRadius}px;\nbackdrop-filter: blur(${cssBlur}px);\nbox-shadow: 0 ${shadowY}px ${shadowBlur}px rgba(0, 0, 0, 0.18);\ncolor: ${cssTextCol};`;

  return (
    <div className="visual-studio-root">
      <div className="visual-mode-bar" role="tablist" aria-label="Interactive utilities studio">
        {(
          [
            ['calculator', 'Calculators'],
            ['date', 'Dates & Timezones'],
            ['converter', 'Unit Converters'],
            ['timer', 'Timers & Keys'],
            ['css', 'CSS, Contrast & Ratio'],
            ['crypto', 'WebCrypto & Dev'],
            ['barcode', 'QR & Barcode'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pane === id}
            className={pane === id ? 'pill-btn-primary' : 'pill-btn'}
            style={{ height: 31, fontSize: '0.73rem', padding: '0 10px', flexShrink: 0 }}
            onClick={() => setPane(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {pane === 'calculator' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(['loan', 'compound', 'roi', 'bmi', 'percent'] as const).map((k) => (
              <button key={k} type="button" className={calcKind === k ? 'pill-btn-primary' : 'pill-btn'} style={{ height: 27, fontSize: '0.72rem', textTransform: 'uppercase' }} onClick={() => setCalcKind(k)}>
                {k}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {calcKind === 'bmi' ? 'Weight (kg)' : 'Amount / Cost'}
              <input type="number" value={valA} onChange={(e) => setValA(Number(e.target.value) || 0)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {calcKind === 'roi' ? 'Return Value' : 'Rate % / Percent'}
              <input type="number" step="0.1" value={valB} onChange={(e) => setValB(Number(e.target.value) || 0)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {calcKind === 'bmi' ? 'Height (cm)' : 'Months / Years'}
              <input type="number" value={valC} onChange={(e) => setValC(Number(e.target.value) || 1)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            </label>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent)' }}>{calcResult.primary}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{calcResult.detail}</div>
            {(calcKind === 'loan' || calcKind === 'compound') && valA > 0 && (
              <div style={{ display: 'flex', height: 8, borderRadius: 999, overflow: 'hidden', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }} title={`Principal ${calcResult.principalPct}% vs Growth/Interest ${100 - calcResult.principalPct}%`}>
                <div style={{ width: `${calcResult.principalPct}%`, background: 'var(--text-primary)' }} />
                <div style={{ flex: 1, background: 'var(--accent)' }} />
              </div>
            )}
          </div>
        </div>
      )}

      {pane === 'date' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Start Date
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              End Date
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }} />
            </label>
            <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Add/Subtract Days
              <input type="number" value={daysOffset} onChange={(e) => setDaysOffset(Number(e.target.value) || 0)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }} />
            </label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
            <div style={{ padding: 10, borderRadius: 9, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Calendar Difference</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent)' }}>{dateStats.totalDays} days</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{(dateStats.totalDays / 7).toFixed(1)} weeks</div>
            </div>
            <div style={{ padding: 10, borderRadius: 9, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Working Days (Mon–Fri)</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{dateStats.workDays} days</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{dateStats.weekendDays} weekend days</div>
            </div>
            <div style={{ padding: 10, borderRadius: 9, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{daysOffset >= 0 ? `+${daysOffset}` : daysOffset} Days From Start</div>
              <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 800 }}>{dateStats.addedDate}</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '0.72rem', color: 'var(--text-secondary)', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            {(['UTC', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Asia/Tokyo'] as const).map((tz) => (
              <span key={tz}>
                <strong>{tz.split('/').pop()?.replace('_', ' ')}:</strong>{' '}
                {new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', weekday: 'short' }).format(new Date())}
              </span>
            ))}
          </div>
        </div>
      )}

      {pane === 'converter' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(['length', 'weight', 'temp', 'bytes', 'base'] as const).map((fam) => (
              <button
                key={fam}
                type="button"
                className={convFamily === fam ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 27, fontSize: '0.72rem', textTransform: 'capitalize' }}
                onClick={() => {
                  setConvFamily(fam);
                  if (fam === 'weight') { setFromUnit('kg'); setToUnit('lb'); }
                  if (fam === 'length') { setFromUnit('m'); setToUnit('ft'); }
                }}
              >
                {fam}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input type="number" value={convInput} onChange={(e) => setConvInput(Number(e.target.value) || 0)} style={{ width: 120, padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
            {(convFamily === 'length' || convFamily === 'weight') && (
              <>
                <select value={fromUnit} onChange={(e) => setFromUnit(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  {Object.keys(convFamily === 'weight' ? WEIGHT_KG : LENGTH_M).map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
                <span>→</span>
                <select value={toUnit} onChange={(e) => setToUnit(e.target.value)} style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  {Object.keys(convFamily === 'weight' ? WEIGHT_KG : LENGTH_M).map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </>
            )}
          </div>
          <div className="mono" style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.84rem', fontWeight: 700 }}>
            {convertedText}
          </div>
        </div>
      )}

      {pane === 'timer' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="mono" style={{ fontSize: '1.6rem', fontWeight: 800 }}>
              {String(Math.floor(elapsedMs / 60000)).padStart(2, '0')}:
              {String(Math.floor((elapsedMs % 60000) / 1000)).padStart(2, '0')}.
              {Math.floor((elapsedMs % 1000) / 100)}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="pill-btn-primary" onClick={() => setTimerOn((v) => !v)}>
                {timerOn ? 'Pause' : 'Start Clock'}
              </button>
              <button type="button" className="pill-btn" onClick={() => { setTimerOn(false); setElapsedMs(0); }}>Reset</button>
              <button type="button" className="pill-btn" onClick={() => setDiceVal(1 + Math.floor(Math.random() * 6))}>
                Roll Dice ({diceVal})
              </button>
            </div>
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Keyboard Signal: <strong className="mono">{lastKey}</strong>
          </div>
        </div>
      )}

      {pane === 'css' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Bg A <input type="color" value={cssBgA} aria-label="Color A" onChange={(e) => setCssBgA(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Bg B <input type="color" value={cssBgB} aria-label="Color B" onChange={(e) => setCssBgB(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Text <input type="color" value={cssTextCol} aria-label="Text Color" onChange={(e) => setCssTextCol(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.72rem' }}>Radius {cssRadius}px <input type="range" min={0} max={48} value={cssRadius} onChange={(e) => setCssRadius(Number(e.target.value))} /></label>
            <label style={{ fontSize: '0.72rem' }}>Glass Blur {cssBlur}px <input type="range" min={0} max={32} value={cssBlur} onChange={(e) => setCssBlur(Number(e.target.value))} /></label>
            <label style={{ fontSize: '0.72rem' }}>Shadow Blur {shadowBlur}px <input type="range" min={0} max={64} value={shadowBlur} onChange={(e) => setShadowBlur(Number(e.target.value))} /></label>
            <label style={{ fontSize: '0.72rem' }}>Shadow Y {shadowY}px <input type="range" min={0} max={40} value={shadowY} onChange={(e) => setShadowY(Number(e.target.value))} /></label>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '7px 10px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.74rem' }}>
            <span><strong>WCAG Contrast:</strong> {contrastRatio.toFixed(2)}:1</span>
            <span style={{ color: contrastRatio >= 4.5 ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
              AA {contrastRatio >= 4.5 ? 'PASS' : 'FAIL'}
            </span>
            <span style={{ color: contrastRatio >= 7 ? 'var(--success)' : 'var(--text-muted)', fontWeight: 700 }}>
              AAA {contrastRatio >= 7 ? 'PASS' : 'FAIL'}
            </span>
            <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Aspect:
              <input type="number" value={aspectW} onChange={(e) => setAspectW(Math.max(1, Number(e.target.value) || 1))} style={{ width: 64, padding: '3px 6px', borderRadius: 6, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }} />
              ×
              <input type="number" value={aspectH} onChange={(e) => setAspectH(Math.max(1, Number(e.target.value) || 1))} style={{ width: 64, padding: '3px 6px', borderRadius: 6, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }} />
              <strong className="mono">{aspectRatioText}</strong>
            </span>
          </div>
          <div style={{ padding: 24, textAlign: 'center', fontWeight: 700, background: `linear-gradient(135deg, ${cssBgA}, ${cssBgB})`, borderRadius: cssRadius, color: cssTextCol, boxShadow: `0 ${shadowY}px ${shadowBlur}px rgba(0, 0, 0, 0.22)` }}>
            Live Visual Preview · {tool.name} ({contrastRatio.toFixed(2)}:1)
          </div>
          <pre className="mono" style={{ margin: 0, padding: 8, borderRadius: 8, background: 'var(--bg-surface)', fontSize: '0.73rem', overflowX: 'auto' }}>{generatedCssCode}</pre>
        </div>
      )}

      {pane === 'crypto' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <button type="button" className="pill-btn-primary" style={{ height: 29, fontSize: '0.73rem' }} onClick={() => void generateWebCryptoKeys()}>
              Generate Keypair (PEM)
            </button>
            <button type="button" className="pill-btn" style={{ height: 29, fontSize: '0.73rem' }} onClick={runRegexTest}>
              Test RegEx
            </button>
            <button type="button" className="pill-btn" style={{ height: 29, fontSize: '0.73rem' }} onClick={decodeJwtInput}>
              Inspect JWT
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 29, fontSize: '0.73rem' }}
              onClick={() => setCryptoOut(`Cron ("${cronInput}"):\n${explainCronExpr(cronInput)}`)}
            >
              Explain Cron
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 29, fontSize: '0.73rem' }}
              onClick={() => setCryptoOut(`Random Strong Passphrase:\n${crypto.randomUUID().slice(0, 8)}-${crypto.randomUUID().slice(9, 13)}-${crypto.randomUUID().slice(24, 32)}`)}
            >
              Random UUID / Secret
            </button>
            <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, marginLeft: 'auto' }}>{chmodValue}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <label style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Cron:
              <input type="text" value={cronInput} onChange={(e) => setCronInput(e.target.value)} className="mono" style={{ width: 130, padding: '4px 7px', borderRadius: 6, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.73rem' }} />
            </label>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{explainCronExpr(cronInput)}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '0.72rem' }}>
            {(Object.keys(chmodBits) as Array<keyof typeof chmodBits>).map((k) => (
              <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <input type="checkbox" checked={chmodBits[k]} onChange={() => setChmodBits((prev) => ({ ...prev, [k]: !prev[k] }))} />
                {k.toUpperCase()}
              </label>
            ))}
          </div>
          <input type="text" value={regexPat} onChange={(e) => setRegexPat(e.target.value)} placeholder="RegEx pattern..." className="mono" style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.76rem' }} />
          <textarea rows={3} value={devInput} onChange={(e) => setDevInput(e.target.value)} className="mono" style={{ padding: 8, borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.76rem' }} />
          {cryptoOut && <pre className="mono" style={{ margin: 0, padding: 8, borderRadius: 8, background: 'var(--bg-surface)', fontSize: '0.74rem', whiteSpace: 'pre-wrap' }}>{cryptoOut}</pre>}
        </div>
      )}

      {pane === 'barcode' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className={qrMode === 'text' ? 'pill-btn-primary' : 'pill-btn'} style={{ height: 27, fontSize: '0.72rem' }} onClick={() => setQrMode('text')}>URL / Text</button>
            <button
              type="button"
              className={qrMode === 'wifi' ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 27, fontSize: '0.72rem' }}
              onClick={() => {
                setQrMode('wifi');
                setQrInput(formatWifiQrString(wifiSsid, wifiPass, wifiEnc));
              }}
            >
              Wi-Fi Network QR
            </button>
          </div>
          {qrMode === 'text' ? (
            <input type="text" value={qrInput} onChange={(e) => setQrInput(e.target.value)} placeholder="Enter URL, Wi-Fi SSID, or code..." style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
              <input
                type="text"
                value={wifiSsid}
                placeholder="Wi-Fi Name (SSID)"
                onChange={(e) => {
                  const s = e.target.value;
                  setWifiSsid(s);
                  setQrInput(formatWifiQrString(s, wifiPass, wifiEnc));
                }}
                style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
              />
              <input
                type="text"
                value={wifiPass}
                placeholder="Wi-Fi Password"
                onChange={(e) => {
                  const p = e.target.value;
                  setWifiPass(p);
                  setQrInput(formatWifiQrString(wifiSsid, p, wifiEnc));
                }}
                style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
              />
              <select
                value={wifiEnc}
                onChange={(e) => {
                  const enc = e.target.value as 'WPA' | 'WEP' | 'nopass';
                  setWifiEnc(enc);
                  setQrInput(formatWifiQrString(wifiSsid, wifiPass, enc));
                }}
                style={{ padding: '6px 8px', borderRadius: 7, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
              >
                <option value="WPA">WPA/WPA2</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Open (No Pass)</option>
              </select>
            </div>
          )}
          {qrSvg && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 12, background: '#fff', borderRadius: 10 }}>
              <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`} alt="Generated QR code" style={{ width: 190, height: 190 }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                  download="newyear-qr.svg"
                  className="pill-btn-primary"
                  style={{ height: 28, fontSize: '0.73rem', textDecoration: 'none' }}
                >
                  Download QR (.svg)
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

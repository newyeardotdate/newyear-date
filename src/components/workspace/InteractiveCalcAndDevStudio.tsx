import React, { useEffect, useMemo, useState } from 'react';
import { generateQrSvg } from '@/engines/dev-data-engine';
import type { ToolManifest } from '@/registry/tools.manifest';

type StudioPane = 'calculator' | 'converter' | 'timer' | 'css' | 'crypto' | 'barcode';

interface InteractiveCalcAndDevStudioProps {
  tool: ToolManifest;
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

function resolveInitialPane(slug: string): StudioPane {
  if (slug.includes('stopwatch') || slug.includes('timer') || slug.includes('pomodoro') || slug.includes('countdown') || slug.includes('clock') || slug.includes('dice') || slug.includes('random-') || slug.includes('keyboard')) {
    return 'timer';
  }
  if (slug.includes('gradient') || slug.includes('shadow') || slug.includes('border-radius') || slug.includes('contrast') || slug.includes('tailwind') || slug.includes('glassmorphism') || slug.includes('neumorphism') || slug.includes('brutalism') || slug.includes('css-') || slug.includes('type-scale') || slug.includes('font-') || slug.includes('clamp') || slug.includes('px-to-rem') || slug.includes('golden-ratio') || slug.includes('viewport') || slug.includes('grid-calc') || slug.includes('spacing') || slug.includes('color-tools')) {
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

  // CSS Visual Generator state
  const [cssBgA, setCssBgA] = useState('#B91C2B');
  const [cssBgB, setCssBgB] = useState('#1D1D1F');
  const [cssRadius, setCssRadius] = useState(18);
  const [cssBlur, setCssBlur] = useState(18);
  const [cssTextCol, setCssTextCol] = useState('#FFFFFF');

  // Crypto / Dev / RegEx state
  const [devInput, setDevInput] = useState('user@newyear.date\nhello@example.org');
  const [regexPat, setRegexPat] = useState('[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}');
  const [cryptoOut, setCryptoOut] = useState('');
  const [chmodBits, setChmodBits] = useState({ ur: true, uw: true, ux: false, gr: true, gw: false, gx: false, or: true, ow: false, ox: false });

  // QR / Barcode state
  const [qrInput, setQrInput] = useState('https://newyear.date');
  const [qrSvg, setQrSvg] = useState('');

  useEffect(() => {
    setPane(resolveInitialPane(tool.slug));
  }, [tool.slug]);

  useEffect(() => {
    if (!timerOn) return;
    const t = setInterval(() => setElapsedMs((ms) => ms + 100), 100);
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
      const kg = Math.max(20, valA > 300 ? 72 : valA);
      const cm = Math.max(100, valC < 100 ? 175 : valC);
      const bmi = kg / ((cm / 100) ** 2);
      const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy Weight' : bmi < 30 ? 'Overweight' : 'Obese Range';
      return { primary: `BMI ${bmi.toFixed(1)}`, detail: `${cat} (${kg} kg / ${cm} cm)` };
    }
    if (calcKind === 'compound') {
      const years = Math.max(1, valC > 50 ? Math.round(valC / 12) : valC);
      const amt = valA * Math.pow(1 + valB / 100, years);
      return { primary: `$${amt.toFixed(2)}`, detail: `Initial $${valA.toFixed(0)} at ${valB}% over ${years} yrs (+$${(amt - valA).toFixed(2)} growth)` };
    }
    if (calcKind === 'roi') {
      const cost = valA;
      const rev = valB < 50 ? valA * 1.45 : valB;
      const profit = rev - cost;
      const roi = cost > 0 ? (profit / cost) * 100 : 0;
      return { primary: `${roi.toFixed(1)}% ROI`, detail: `Net Profit: $${profit.toFixed(2)} (Cost $${cost} → Return $${rev.toFixed(2)})` };
    }
    if (calcKind === 'percent') {
      const res = (valB / 100) * valA;
      return { primary: `${res.toFixed(2)}`, detail: `${valB}% of ${valA}` };
    }
    // Loan / EMI
    const r = valB / 100 / 12;
    const months = Math.max(1, valC);
    const emi = r === 0 ? valA / months : (valA * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
    const total = emi * months;
    return { primary: `$${emi.toFixed(2)} / mo`, detail: `Total Paid: $${total.toFixed(2)} · Interest: $${(total - valA).toFixed(2)}` };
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

  const generatedCssCode = `background: linear-gradient(135deg, ${cssBgA}, ${cssBgB});\nborder-radius: ${cssRadius}px;\nbackdrop-filter: blur(${cssBlur}px);\ncolor: ${cssTextCol};`;

  return (
    <div className="visual-studio-root">
      <div className="visual-mode-bar" role="tablist" aria-label="Interactive utilities studio">
        {(
          [
            ['calculator', 'Calculators'],
            ['converter', 'Unit Converters'],
            ['timer', 'Timers & Keys'],
            ['css', 'CSS & Color Studio'],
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
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent)' }}>{calcResult.primary}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2 }}>{calcResult.detail}</div>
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
            <input type="color" value={cssBgA} aria-label="Color A" onChange={(e) => setCssBgA(e.target.value)} />
            <input type="color" value={cssBgB} aria-label="Color B" onChange={(e) => setCssBgB(e.target.value)} />
            <input type="color" value={cssTextCol} aria-label="Text Color" onChange={(e) => setCssTextCol(e.target.value)} />
            <label style={{ fontSize: '0.73rem' }}>Radius {cssRadius}px <input type="range" min={0} max={48} value={cssRadius} onChange={(e) => setCssRadius(Number(e.target.value))} /></label>
            <label style={{ fontSize: '0.73rem' }}>Blur {cssBlur}px <input type="range" min={0} max={32} value={cssBlur} onChange={(e) => setCssBlur(Number(e.target.value))} /></label>
          </div>
          <div style={{ padding: 24, textAlign: 'center', fontWeight: 700, background: `linear-gradient(135deg, ${cssBgA}, ${cssBgB})`, borderRadius: cssRadius, color: cssTextCol }}>
            Live Visual Preview · {tool.name}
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
          <input type="text" value={qrInput} onChange={(e) => setQrInput(e.target.value)} placeholder="Enter URL, Wi-Fi SSID, or code..." style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }} />
          {qrSvg && (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 12, background: '#fff', borderRadius: 10 }}>
              <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`} alt="Generated QR code" style={{ width: 190, height: 190 }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

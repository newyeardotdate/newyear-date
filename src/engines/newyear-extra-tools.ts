// Pure client-side processors for the 10 extra fast-running newyear.date utilities.

/** Shift .srt / .vtt subtitle timestamps by offsetSeconds (optional first line: "offset: +2.5") */
export function shiftSubtitleTimestamps(raw: string): string {
  const lines = raw.trim().split(/\r?\n/);
  let offsetSec = 1.5;
  let bodyLines = lines;

  const firstMatch = lines[0]?.trim().match(/^offset\s*:\s*([+-]?\d+(?:\.\d+)?)$/i);
  if (firstMatch) {
    offsetSec = Number(firstMatch[1]);
    bodyLines = lines.slice(1);
  }

  const offsetMs = Math.round(offsetSec * 1000);
  const tsRegex = /(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/g;

  const shiftTime = (h: string, m: string, s: string, ms: string, sep: string) => {
    const total = Math.max(
      0,
      ((Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(ms) + offsetMs),
    );
    const nh = Math.floor(total / 3600000);
    const nm = Math.floor((total % 3600000) / 60000);
    const ns = Math.floor((total % 60000) / 1000);
    const nms = total % 1000;
    return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}:${String(ns).padStart(2, '0')}${sep}${String(nms).padStart(3, '0')}`;
  };

  let hitCount = 0;
  const shifted = bodyLines
    .map((line) =>
      line.replace(tsRegex, (full, h: string, m: string, s: string, ms: string) => {
        hitCount += 1;
        const sep = full.includes(',') ? ',' : '.';
        return shiftTime(h, m, s, ms, sep);
      }),
    )
    .join('\n');

  if (hitCount === 0) {
    throw new Error('Paste valid .srt or .vtt cue lines (e.g. 00:00:04,200 --> 00:00:07,800).');
  }

  return `# Shifted ${hitCount} timestamps by ${offsetSec >= 0 ? '+' : ''}${offsetSec}s\n\n${shifted}`;
}

/** Scrub API keys, Bearer JWTs, IPv4 addresses, cards, SSNs, emails, and phones from logs/prompts */
export function scrubAiSecrets(raw: string): string {
  const counts: Record<string, number> = {};
  const bump = (key: string) => {
    counts[key] = (counts[key] ?? 0) + 1;
  };

  let out = raw;
  const rules: [string, RegExp, string][] = [
    ['AWS Key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, '<AWS_KEY>'],
    ['GitHub Token', /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{24,})\b/g, '<GITHUB_TOKEN>'],
    ['API Secret', /\b(sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,})\b/g, '<API_KEY>'],
    ['Bearer JWT', /\bBearer\s+eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gi, 'Bearer <JWT_REDACTED>'],
    ['Private IP/IPv4', /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g, '<IP_ADDRESS>'],
    ['Email', /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '<EMAIL>'],
    ['SSN', /\b\d{3}-\d{2}-\d{4}\b/g, '<SSN_REDACTED>'],
    ['Card Number', /\b(?:\d[ -]*?){13,16}\b/g, '<CARD_REDACTED>'],
    ['Phone', /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-])\d{3}[\s-]\d{4}/g, '<PHONE>'],
  ];

  for (const [label, pattern, replacement] of rules) {
    out = out.replace(pattern, () => {
      bump(label);
      return replacement;
    });
  }

  const summary = Object.entries(counts)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

  return `# Redacted locally (${summary || 'no sensitive tokens spotted'})\n\n${out}`;
}

/** Decode Base64 PEM X.509 certificates with minimal pure-JS ASN.1 TLV traversal */
export function decodePemCertificate(raw: string): string {
  const b64 = raw
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');

  if (!b64 || b64.length < 32) {
    throw new Error('Paste a PEM certificate starting with -----BEGIN CERTIFICATE-----.');
  }

  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));

  interface AsnNode {
    tag: number;
    headerLen: number;
    len: number;
    start: number;
    end: number;
    children: AsnNode[];
  }

  const parseNode = (offset: number): AsnNode => {
    const tag = bytes[offset];
    let pos = offset + 1;
    let len = bytes[pos++];
    if (len & 0x80) {
      const numBytes = len & 0x7f;
      len = 0;
      for (let i = 0; i < numBytes; i++) {
        len = (len << 8) | bytes[pos++];
      }
    }
    const headerLen = pos - offset;
    const end = Math.min(bytes.length, offset + headerLen + len);
    const children: AsnNode[] = [];
    if ((tag & 0x20) !== 0) {
      let cur = pos;
      while (cur < end) {
        const child = parseNode(cur);
        children.push(child);
        if (child.end <= cur) break;
        cur = child.end;
      }
    }
    return { tag, headerLen, len, start: offset, end, children };
  };

  const dec = new TextDecoder();
  const readBytes = (n: AsnNode) => bytes.slice(n.start + n.headerLen, n.end);
  const readStr = (n: AsnNode) => dec.decode(readBytes(n));
  const toHex = (arr: Uint8Array) =>
    Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join(':');

  const oidName = (oidBytes: Uint8Array): string => {
    const hex = Array.from(oidBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const map: Record<string, string> = {
      '550403': 'CN',
      '550406': 'C',
      '550407': 'L',
      '550408': 'ST',
      '55040a': 'O',
      '55040b': 'OU',
    };
    return map[hex] ?? '';
  };

  const extractDn = (seq: AsnNode | undefined): string => {
    if (!seq) return 'Unknown';
    const parts: string[] = [];
    for (const setNode of seq.children) {
      const inner = setNode.children[0];
      if (!inner || inner.children.length < 2) continue;
      const key = oidName(readBytes(inner.children[0]));
      const val = readStr(inner.children[1]);
      if (key) parts.push(`${key}=${val}`);
    }
    return parts.join(', ') || 'Present';
  };

  const parseAsnTime = (n: AsnNode | undefined): string => {
    if (!n) return 'Unknown';
    const s = readStr(n);
    const isGen = n.tag === 0x18;
    const yr = isGen ? s.slice(0, 4) : (Number(s.slice(0, 2)) >= 50 ? `19${s.slice(0, 2)}` : `20${s.slice(0, 2)}`);
    const rest = isGen ? s.slice(4) : s.slice(2);
    const iso = `${yr}-${rest.slice(0, 2)}-${rest.slice(2, 4)}T${rest.slice(4, 6)}:${rest.slice(6, 8)}:${rest.slice(8, 10) || '00'}Z`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? s : d.toISOString();
  };

  const root = parseNode(0);
  const tbs = root.children[0];
  if (!tbs || tbs.children.length < 6) {
    throw new Error('Could not read X.509 TBSCertificate fields.');
  }

  let idx = 0;
  if ((tbs.children[0].tag & 0xe0) === 0xa0) idx = 1; // skip explicit [0] version
  const serialNode = tbs.children[idx];
  const issuerNode = tbs.children[idx + 2];
  const validityNode = tbs.children[idx + 3];
  const subjectNode = tbs.children[idx + 4];

  const notBefore = parseAsnTime(validityNode?.children[0]);
  const notAfter = parseAsnTime(validityNode?.children[1]);
  const expMs = Date.parse(notAfter);
  const daysLeft = Number.isNaN(expMs) ? 'Unknown' : Math.round((expMs - Date.now()) / 86400000);

  // Scan extensions for SAN (OID 2.5.29.17 -> 55 1d 11)
  const sans: string[] = [];
  const extWrap = tbs.children.find((c) => c.tag === 0xa3);
  const extSeq = extWrap?.children[0];
  if (extSeq) {
    for (const ext of extSeq.children) {
      const oidHex = Array.from(readBytes(ext.children[0] ?? ext), (b) => b.toString(16).padStart(2, '0')).join('');
      if (oidHex === '551d11') {
        const oct = ext.children[ext.children.length - 1];
        if (oct) {
          const sanInner = parseNode(oct.start + oct.headerLen);
          for (const entry of sanInner.children) {
            if (entry.tag === 0x82) sans.push(readStr(entry));
            else if (entry.tag === 0x87) {
              const ipBytes = readBytes(entry);
              if (ipBytes.length === 4) sans.push(Array.from(ipBytes).join('.'));
            }
          }
        }
      }
    }
  }

  return [
    `Subject: ${extractDn(subjectNode)}`,
    `Issuer: ${extractDn(issuerNode)}`,
    `Serial: ${serialNode ? toHex(readBytes(serialNode)) : 'Unknown'}`,
    `Valid From: ${notBefore}`,
    `Expires At: ${notAfter} (${typeof daysLeft === 'number' ? `${daysLeft} day(s) remaining` : daysLeft})`,
    `SANs: ${sans.length > 0 ? sans.join(', ') : 'None embedded'}`,
    `Certificate Byte Length: ${bytes.length} B`,
  ].join('\n');
}

/** Normalize messy bank statement CSV/TSV rows and compute summary cashflow */
export function normalizeBankStatementCsv(raw: string): string {
  const lines = raw.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('Paste a header row plus at least one transaction line.');
  }

  const splitRow = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQ = false;
    const sep = line.includes('\t') ? '\t' : ',';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQ = !inQ;
      else if (ch === sep && !inQ) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };

  const normalizeDate = (v: string) => {
    const m = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (!m) return v;
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yr}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  };

  const parseAmount = (v: string): number => {
    const isNeg = /\(.*\)/.test(v) || /\bDR\b/i.test(v) || v.trim().startsWith('-');
    const num = Number(v.replace(/[^0-9.]/g, '')) || 0;
    return isNeg ? -num : num;
  };

  const rows = lines.slice(1).map(splitRow);
  let credits = 0;
  let debits = 0;
  const cleanedLines = ['date_iso,description,amount'];

  for (const cols of rows) {
    const dateIso = normalizeDate(cols[0] ?? '');
    const desc = (cols[1] ?? '').replace(/\s+/g, ' ').replace(/"/g, '""');
    const amt = parseAmount(cols[2] ?? '0');
    if (amt >= 0) credits += amt;
    else debits += Math.abs(amt);
    cleanedLines.push(`${dateIso},"${desc}",${amt.toFixed(2)}`);
  }

  const net = credits - debits;
  return [
    `Normalized ${rows.length} rows | Credits: +${credits.toFixed(2)} | Debits: -${debits.toFixed(2)} | Net: ${net >= 0 ? '+' : ''}${net.toFixed(2)}`,
    '',
    ...cleanedLines,
  ].join('\n');
}

/** Generate RFC 5545 .ics calendar file or parse incoming VCALENDAR invite */
export function buildOrParseIcs(raw: string): string {
  const trimmed = raw.trim();
  if (/BEGIN:VCALENDAR/i.test(trimmed)) {
    const getProp = (k: string) => trimmed.match(new RegExp(`^${k}(?:;[^:]*)?:(.*)$`, 'im'))?.[1]?.trim() ?? 'Not set';
    return [
      `Event Summary: ${getProp('SUMMARY')}`,
      `Starts: ${getProp('DTSTART')}`,
      `Ends: ${getProp('DTEND')}`,
      `Location: ${getProp('LOCATION')}`,
      `Organizer: ${getProp('ORGANIZER')}`,
      `Description: ${getProp('DESCRIPTION')}`,
      `UID: ${getProp('UID')}`,
    ].join('\n');
  }

  const fields = Object.fromEntries(
    trimmed
      .split(/\r?\n/)
      .map((l) => l.split('='))
      .filter(([k, v]) => k && v !== undefined)
      .map(([k, ...v]) => [k.trim().toLowerCase(), v.join('=').trim()]),
  );

  const title = fields.title || 'NewYear Fresh Sync';
  const datePart = (fields.date || '2026-12-20').replace(/-/g, '');
  const timePart = (fields.time || '10:00').replace(/:/g, '').padEnd(4, '0') + '00';
  const durMin = Math.max(5, Number(fields.durationmin || 45));
  const startDt = new Date(`${fields.date || '2026-12-20'}T${fields.time || '10:00'}:00Z`);
  const endDt = new Date(startDt.getTime() + durMin * 60000);
  const fmtIso = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//newyear.date//VMS Productions//EN',
    'BEGIN:VEVENT',
    `UID:ny-${datePart}-${timePart}@newyear.date`,
    `DTSTAMP:${fmtIso(new Date())}`,
    `DTSTART:${Number.isNaN(startDt.getTime()) ? `${datePart}T${timePart}Z` : fmtIso(startDt)}`,
    `DTEND:${Number.isNaN(endDt.getTime()) ? `${datePart}T${timePart}Z` : fmtIso(endDt)}`,
    `SUMMARY:${title}`,
    `LOCATION:${fields.location || 'Browser-Local'}`,
    `DESCRIPTION:${fields.notes || 'Created locally via newyear.date'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n');
}

/** Parse email headers for From/Return-Path spoofing mismatches, auth verdicts, and Received hops */
export function analyzeEmailHeaders(raw: string): string {
  const unfolded = raw.replace(/\r?\n[ \t]+/g, ' ');
  const lines = unfolded.split(/\r?\n/);

  const getHeader = (name: string) =>
    lines.find((l) => l.toLowerCase().startsWith(`${name.toLowerCase()}:`))?.slice(name.length + 1).trim() ?? '';

  const from = getHeader('From');
  const returnPath = getHeader('Return-Path');
  const replyTo = getHeader('Reply-To');
  const auth = getHeader('Authentication-Results');
  const received = lines.filter((l) => /^Received:/i.test(l)).map((l) => l.slice(9).trim());

  const extractDomain = (s: string) => s.match(/@([a-zA-Z0-9.-]+)/)?.[1]?.toLowerCase() ?? '';
  const fromDom = extractDomain(from);
  const retDom = extractDomain(returnPath);
  const replyDom = extractDomain(replyTo);

  const authFlags = ['spf', 'dkim', 'dmarc']
    .map((k) => {
      const m = auth.match(new RegExp(`${k}=([a-zA-Z0-9_-]+)`, 'i'));
      return `${k.toUpperCase()}: ${m ? m[1] : 'not listed'}`;
    })
    .join(' | ');

  const mismatchNote =
    fromDom && retDom && fromDom !== retDom
      ? `Notice: From domain (${fromDom}) differs from Return-Path (${retDom})`
      : 'Alignment: Return-Path matches From domain or not specified';

  const replyNote =
    fromDom && replyDom && fromDom !== replyDom
      ? `\nWarning: Reply-To domain (${replyDom}) differs from From (${fromDom})`
      : '';

  return [
    `From: ${from || 'Missing'}`,
    `Return-Path: ${returnPath || 'Missing'}`,
    `Subject: ${getHeader('Subject') || 'None'}`,
    `Auth Results: ${authFlags}`,
    `${mismatchNote}${replyNote}`,
    `Relay Hops (${received.length}):`,
    ...received.slice(0, 6).map((hop, idx) => `  ${idx + 1}. ${hop.slice(0, 140)}`),
  ].join('\n');
}

/** Convert DMS <-> Decimal coordinates or summarize GeoJSON FeatureCollection into CSV */
export function convertGeoJsonOrCoords(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const geo = JSON.parse(trimmed) as {
      type?: string;
      features?: { geometry?: { type?: string; coordinates?: unknown }; properties?: Record<string, unknown> }[];
    };
    const features = Array.isArray(geo.features) ? geo.features : [];
    const propKeys = Array.from(
      new Set(features.flatMap((f) => Object.keys(f.properties ?? {}))),
    ).slice(0, 6);

    const csvHeader = ['geom_type', ...propKeys].join(',');
    const csvRows = features.slice(0, 20).map((f) =>
      [f.geometry?.type ?? 'Unknown', ...propKeys.map((k) => JSON.stringify(f.properties?.[k] ?? ''))].join(','),
    );

    return [
      `GeoJSON Type: ${geo.type ?? 'Object'}`,
      `Feature Count: ${features.length}`,
      `Property Columns: ${propKeys.join(', ') || 'None'}`,
      '',
      csvHeader,
      ...csvRows,
    ].join('\n');
  }

  // Decimal Lat, Lon -> DMS
  const decMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (decMatch) {
    const lat = Number(decMatch[1]);
    const lon = Number(decMatch[2]);
    const toDms = (deg: number, pos: string, neg: string) => {
      const dir = deg >= 0 ? pos : neg;
      const abs = Math.abs(deg);
      const d = Math.floor(abs);
      const minFloat = (abs - d) * 60;
      const m = Math.floor(minFloat);
      const s = ((minFloat - m) * 60).toFixed(2);
      return `${d}° ${m}' ${s}" ${dir}`;
    };
    return `Decimal: ${lat.toFixed(6)}, ${lon.toFixed(6)}\nDMS: ${toDms(lat, 'N', 'S')}, ${toDms(lon, 'E', 'W')}\nGeoJSON Point: ${JSON.stringify({ type: 'Point', coordinates: [lon, lat] })}`;
  }

  // DMS -> Decimal
  const dmsRegex = /(\d+)[°\s]+(\d+)['\s]+(\d+(?:\.\d+)?)["\s]*([NSns])\s*,?\s*(\d+)[°\s]+(\d+)['\s]+(\d+(?:\.\d+)?)["\s]*([EWew])/;
  const dms = trimmed.match(dmsRegex);
  if (dms) {
    const lat = (Number(dms[1]) + Number(dms[2]) / 60 + Number(dms[3]) / 3600) * (dms[4].toUpperCase() === 'S' ? -1 : 1);
    const lon = (Number(dms[5]) + Number(dms[6]) / 60 + Number(dms[7]) / 3600) * (dms[8].toUpperCase() === 'W' ? -1 : 1);
    return `Decimal: ${lat.toFixed(6)}, ${lon.toFixed(6)}\nGeoJSON Point: ${JSON.stringify({ type: 'Point', coordinates: [Number(lon.toFixed(6)), Number(lat.toFixed(6))] })}`;
  }

  throw new Error('Enter GeoJSON JSON, Decimal coords (40.7484, -73.9857), or DMS coords.');
}

import { dump, load } from 'js-yaml';
import QRCode from 'qrcode';
import { neutralizeCsvFormulaCell, stripUnsafeKeys } from '@/utils/sanitize';

const MAX_TEXT_DATA_CHARS = 15 * 1024 * 1024;

export function jsonToYaml(jsonInput: string): string {
  if (jsonInput.length > MAX_TEXT_DATA_CHARS) throw new Error('Input exceeds 15 MB browser safety limit.');
  const parsed = stripUnsafeKeys(JSON.parse(jsonInput));
  return dump(parsed, { indent: 2, lineWidth: 100 });
}

export function yamlToJson(yamlInput: string): string {
  if (yamlInput.length > MAX_TEXT_DATA_CHARS) throw new Error('Input exceeds 15 MB browser safety limit.');
  const parsed = stripUnsafeKeys(load(yamlInput));
  return JSON.stringify(parsed, null, 2);
}

export async function generateQrSvg(text: string): Promise<string> {
  if (!text.trim()) throw new Error('Enter text, a URL, or Wi-Fi config to generate a QR code.');
  return QRCode.toString(text.trim(), {
    type: 'svg',
    margin: 2,
    width: 240,
    color: { dark: '#1a1714', light: '#fbf8f2' },
  });
}

export function parseCsvLine(line: string, delim = ','): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

export function parseCsvRows(raw: string, delim?: string): string[][] {
  const lines = raw.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return [];
  const d = delim ?? (lines[0].includes('\t') && !lines[0].includes(',') ? '\t' : ',');
  return lines.map((l) => parseCsvLine(l, d).map((c) => c.trim()));
}

export function formatWifiQrString(ssid: string, password: string, auth: 'WPA' | 'WEP' | 'nopass' = 'WPA'): string {
  const esc = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');
  if (auth === 'nopass') return `WIFI:T:nopass;S:${esc(ssid)};;`;
  return `WIFI:T:${auth};S:${esc(ssid)};P:${esc(password)};;`;
}

export function cleanCsvText(
  rawCsv: string,
  options: { trimCells?: boolean; deduplicate?: boolean; dropEmpty?: boolean; neutralizeFormulas?: boolean } = {},
): { cleaned: string; rowCount: number; removedRows: number } {
  if (rawCsv.length > MAX_TEXT_DATA_CHARS) throw new Error('CSV exceeds 15 MB browser safety limit.');
  const lines = rawCsv.split(/\r?\n/);
  const out: string[] = [];
  const seen = new Set<string>();
  let removed = 0;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (options.dropEmpty !== false && !line.trim()) {
      removed += 1;
      continue;
    }
    if (options.trimCells !== false || options.neutralizeFormulas !== false) {
      line = parseCsvLine(line, ',')
        .map((cell) => {
          const trimmed = options.trimCells !== false ? cell.trim() : cell;
          const safe = options.neutralizeFormulas !== false ? neutralizeCsvFormulaCell(trimmed) : trimmed;
          return /[,"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        })
        .join(',');
    }
    if (options.deduplicate && i > 0) {
      if (seen.has(line)) {
        removed += 1;
        continue;
      }
      seen.add(line);
    }
    out.push(line);
  }

  return {
    cleaned: out.join('\n'),
    rowCount: Math.max(0, out.length - 1),
    removedRows: removed,
  };
}

import { dump, load } from 'js-yaml';
import QRCode from 'qrcode';

export function jsonToYaml(jsonInput: string): string {
  const parsed = JSON.parse(jsonInput);
  return dump(parsed, { indent: 2, lineWidth: 100 });
}

export function yamlToJson(yamlInput: string): string {
  const parsed = load(yamlInput);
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

export function formatWifiQrString(ssid: string, password: string, auth: 'WPA' | 'WEP' | 'nopass' = 'WPA'): string {
  return `WIFI:T:${auth};S:${ssid};P:${password};;`;
}

export function cleanCsvText(
  rawCsv: string,
  options: { trimCells?: boolean; deduplicate?: boolean; dropEmpty?: boolean } = {},
): { cleaned: string; rowCount: number; removedRows: number } {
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
    if (options.trimCells !== false) {
      line = line
        .split(',')
        .map((cell) => cell.trim())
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

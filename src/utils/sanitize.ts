/**
 * Zero-dependency client security & sanitization utilities for newyear.date.
 * Guards against prototype pollution, unsafe URL schemes, filename traversal,
 * SVG/JSON-LD injection, and spreadsheet CSV formula execution.
 */

const BLOCKED_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Recursively removes prototype-pollution keys from parsed JSON payloads. */
export function stripUnsafeKeys<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUnsafeKeys(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (BLOCKED_OBJECT_KEYS.has(k)) continue;
      out[k] = stripUnsafeKeys(v);
    }
    return out as T;
  }
  return value;
}

/** Sanitizes downloaded filenames to prevent traversal or control-character spoofing. */
export function sanitizeDownloadFilename(rawName: string, fallback = 'newyear-output.bin'): string {
  const base = rawName
    .split(/[\\/]+/)
    .pop()
    ?.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '')
    .replace(/^\.+/, '')
    .trim();
  if (!base) return fallback;
  return base.slice(0, 120);
}

/** Restricts href targets to relative paths, https, localhost, blob, or raster/svg image data URIs. */
export function sanitizeSafeHref(rawHref: string, fallback = '/'): string {
  const trimmed = String(rawHref || '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(trimmed)) return trimmed;
  if (/^blob:/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|webp|gif|svg\+xml);/i.test(trimmed)) return trimmed;
  return fallback;
}

/** Escapes dangerous SQL identifier characters before double-quoting in DuckDB queries. */
export function sanitizeSqlIdentifier(rawIdent: string, fallback = 'dataset'): string {
  const cleaned = String(rawIdent || '')
    .replace(/[\x00-\x1f\x7f"`;\\]/g, '')
    .replace(/[^a-zA-Z0-9_ -]/g, '')
    .trim();
  return cleaned || fallback;
}

/** Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) in exported/cleaned CSV cells. */
export function neutralizeCsvFormulaCell(cell: string): string {
  if (/^[\s]*[=+\-@\t\r]/.test(cell)) {
    return `'${cell}`;
  }
  return cell;
}

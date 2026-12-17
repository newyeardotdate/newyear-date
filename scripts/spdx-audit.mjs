#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const lockPath = path.join(root, 'package-lock.json');

if (!fs.existsSync(lockPath)) {
  console.error('package-lock.json not found');
  process.exit(1);
}

const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const packages = lock.packages || {};

const RESTRICTIVE_PATTERNS = [/\bAGPL\b/i, /\bSSPL\b/i, /\bGPL-3\.0\b/i, /\bGPL-2\.0\b/i];
const counts = new Map();
const flagged = [];
let total = 0;

for (const [pkgPath, meta] of Object.entries(packages)) {
  if (!pkgPath) continue;
  total += 1;
  let license = meta.license;
  if (!license) {
    const pkgJsonPath = path.join(root, pkgPath, 'package.json');
    if (fs.existsSync(pkgJsonPath)) {
      try {
        const pj = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
        license = pj.license || (Array.isArray(pj.licenses) ? pj.licenses.map((l) => l.type).join(' OR ') : 'UNSPECIFIED');
      } catch {
        license = 'UNSPECIFIED';
      }
    } else {
      license = 'UNSPECIFIED';
    }
  }

  const licStr = typeof license === 'string' ? license : JSON.stringify(license);
  counts.set(licStr, (counts.get(licStr) || 0) + 1);
  if (RESTRICTIVE_PATTERNS.some((rx) => rx.test(licStr))) {
    flagged.push({ package: pkgPath, license: licStr });
  }
}

console.log(`SPDX License Audit (${total} locked packages):`);
for (const [lic, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  - ${lic}: ${n}`);
}

if (flagged.length > 0) {
  console.warn('\nFlagged restrictive/copyleft packages:');
  for (const item of flagged) {
    console.warn(`  ! ${item.package} (${item.license})`);
  }
  process.exitCode = 2;
} else {
  console.log('\nPASS: Zero AGPL/SSPL/GPL copyleft packages detected.');
}

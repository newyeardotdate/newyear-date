# Contributing to newyear.date

Thank you for helping grow a **100% free, zero-upload browser utility workspace** anyone can use.

## Ways to Contribute

- **Add or improve a browser-local tool** (`src/registry/tools.manifest.ts`, `src/workers/compute.worker.ts`, `src/engines/`)
- **Improve Vibe Workflow auto-bridging** (`src/ai/tool-ports.ts`, `src/ai/vibe-planner.ts`)
- **Translate static UI dictionaries** (`src/i18n/dictionaries.ts`)
- **Report bugs or request tools** via GitHub Issues

## Development Checks

Before opening a pull request, please ensure all local checks pass:

```bash
npm install
npm run audit:spdx
npm run typecheck
npm run build
```

All contributions must keep file processing **100% client-side** (`0.00 Bytes` uploaded) with permissive open-source licenses only (MIT / Apache-2.0 / BSD / ISC).

# Subdomain & DNS Deployment Guide (`newyear.date`)

Single-origin static deployment for **newyear.date** on Cloudflare Pages or Firebase Hosting at zero backend cost.

## 1. DNS Records (Cloudflare DNS / Registrar)

| Type | Name | Target | Proxy Status | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `CNAME` | `@` (`newyear.date`) | `<project>.pages.dev` | Proxied | Primary root canonical host |
| `CNAME` | `www` | `<project>.pages.dev` | Proxied | `301` redirect alias to `https://newyear.date` |
| `CNAME` | `studio` | `<project>.pages.dev` | Proxied | Opens interactive Spatial Studio directly |
| `CNAME` | `tools` | `<project>.pages.dev` | Proxied | Opens the 609-tool catalog grid |
| `CNAME` | `ai` | `<project>.pages.dev` | Proxied | Opens **NewYear AI** local RAG assistant drawer |
| `CNAME` | `recipes` | `<project>.pages.dev` | Proxied | Opens **Fresh Recipes** (`#r=` workflows) |
| `CNAME` | `r` | `<project>.pages.dev` | Proxied | Stateless shared **Vibe Workflow** `#r=` link host |

## 2. Canonical & Redirect Behavior

- `public/_redirects` permanently `301` forwards `https://www.newyear.date/*` to `https://newyear.date/:splat`.
- `BaseLayout.astro` emits `<link rel="canonical" href="https://newyear.date/..." />` so subdomain views never split search indexing equity.
- `WorkspaceShell.tsx` reads `resolveHostConfig(window.location.hostname)` via `src/config/hosts.ts` at boot so `tools.newyear.date`, `ai.newyear.date`, and `recipes.newyear.date` automatically focus their designated view inside the browser without extra deployments.

## 3. Edge Security & WASM Threading Headers

- `public/_headers` configures `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` strictly on multi-threaded WASM routes (`/video-trim/*`, `/csv-sql/*`, `/local-ai/*`) while applying strict security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) site-wide.
- Immutable 1-year cache headers apply to hashed `/_astro/*` bundles.

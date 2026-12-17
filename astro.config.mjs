import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'node:url';

/** Keeps Cloudflare Pages static bundle strictly under 25 MiB per file;
 * optional ONNX WASM / WebLLM weights load on opt-in from R2 / CDN. */
function excludeOversizedWasmAssets() {
  return {
    name: 'forge-exclude-oversized-wasm',
    generateBundle(_options, bundle) {
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (fileName.endsWith('.wasm') && asset.type === 'asset' && asset.source) {
          const byteLen =
            typeof asset.source === 'string'
              ? Buffer.byteLength(asset.source)
              : asset.source.byteLength;
          if (byteLen > 10 * 1024 * 1024) {
            delete bundle[fileName];
          }
        }
      }
    },
  };
}

export default defineConfig({
  site: 'https://newyear.date',
  output: 'static',
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.includes('/404'),
    }),
  ],
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    plugins: [excludeOversizedWasmAssets()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      chunkSizeWarningLimit: 500,
    },
    worker: {
      format: 'es',
      plugins: () => [excludeOversizedWasmAssets()],
    },
  },
});

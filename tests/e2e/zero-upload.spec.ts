import { expect, test } from '@playwright/test';

const LOCAL_ORIGINS = new Set(['http://127.0.0.1:4325', 'http://localhost:4325', 'http://127.0.0.1:4322', 'http://localhost:4322']);

test.describe('newyear.date Zero-Upload & SEO E2E Suite', () => {
  test('renders home, studio, and Step 4 heavy tool routes with zero console errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const route of [
      '/',
      '/studio',
      '/architecture',
      '/tools/json-formatter',
      '/tools/offline-pdf-ocr',
      '/tools/natural-language-sql-studio',
      '/r/recipe-web-ready-image-pack',
    ]) {
      const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(res?.status()).toBe(200);
    }

    // Verify Point A -> Z mind map SVG & footer Architecture tab link
    await page.goto('/architecture', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('svg[aria-label*="Mind map" i]')).toBeVisible();
    await expect(page.locator('footer a[href="/architecture"]')).toBeVisible();

    // Verify CPU Rack & WebGPU Capacitor drawer controls on /studio
    await page.goto('/studio', { waitUntil: 'networkidle' });
    const rackBtn = page.getByRole('button', { name: /CPU \/ GPU Rack/i });
    await expect(rackBtn).toBeVisible();
    await rackBtn.click();
    await expect(page.getByText(/Quantized Model Capacitor/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Verify GPU/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('verifies SEO JSON-LD, OpenGraph, canonical tags, and internal link mesh', async ({ page }) => {
    await page.goto('/tools/pdf-compress', { waitUntil: 'domcontentloaded' });
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toBe('https://newyear.date/tools/pdf-compress');

    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
    expect(ogTitle).toBeTruthy();

    const jsonLdRaw = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(jsonLdRaw).toBeTruthy();
    const parsed = JSON.parse(jsonLdRaw!);
    const entities = Array.isArray(parsed) ? parsed : parsed['@graph'];
    expect(Array.isArray(entities)).toBe(true);
    expect(entities[0]['@type']).toBe('SoftwareApplication');

    // Internal link mesh present
    const meshLinks = page.locator('section[aria-label="Local tool documentation and internal links"] a');
    expect(await meshLinks.count()).toBeGreaterThan(3);
  });

  test('executes local JSON formatting with strictly 0 outbound upload requests', async ({ page }) => {
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('blob:') || url.startsWith('data:')) return;
      try {
        const origin = new URL(url).origin;
        // Allow initial Google Font stylesheet/woff2 if any, forbid any API/upload traffic after hydration
        if (!LOCAL_ORIGINS.has(origin) && !origin.includes('fonts.googleapis.com') && !origin.includes('fonts.gstatic.com')) {
          externalRequests.push(url);
        }
      } catch {
        // ignore
      }
    });

    await page.goto('/tools/json-formatter', { waitUntil: 'networkidle' });
    const inputArea = page.getByLabel('Tool input');
    await inputArea.fill('{"hello":"world","local":true}');

    externalRequests.length = 0;
    await page.getByRole('button', { name: /Run Now/i }).click();

    const outputArea = page.getByLabel('Tool output');
    await expect(outputArea).toContainText('"hello": "world"');
    expect(externalRequests).toEqual([]);
  });

  test('serves valid PWA manifest and service worker script', async ({ request }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe('newyear.date');

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText).toContain('newyear-shell-v2');
  });
});

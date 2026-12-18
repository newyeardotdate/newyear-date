import { expect, test } from '@playwright/test';

const LOCAL_ORIGINS = new Set(['http://127.0.0.1:4325', 'http://localhost:4325', 'http://127.0.0.1:4322', 'http://localhost:4322', 'http://127.0.0.1:4326', 'http://localhost:4326', 'https://newyear.date']);

test.describe('newyear.date Zero-Upload & SEO E2E Suite', () => {
  test('renders home, studio, and Step 4 heavy tool routes with zero console errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const route of [
      '/',
      '/studio',
      '/compare',
      '/ai',
      '/2027',
      '/architecture',
      '/tools/json-formatter',
      '/tools/offline-pdf-ocr',
      '/tools/natural-language-sql-studio',
      '/r/recipe-web-ready-image-pack',
    ]) {
      const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(res?.status()).toBe(200);
    }

    // Verify Point A -> Z single wireframed blueprint PNG & footer Architecture tab link
    await page.goto('/architecture', { waitUntil: 'load' });
    const archImg = page.locator('img[src="/architecture-wireframe-a-z.png"]');
    await expect(archImg).toBeVisible();
    const imgWidth = await archImg.evaluate((el: HTMLImageElement) => el.naturalWidth);
    expect(imgWidth).toBeGreaterThan(1000);
    await expect(page.locator('footer a[href="/architecture"]')).toBeVisible();

    // Verify CPU Rack & WebGPU Capacitor drawer controls on /studio (open on-demand Local AI drawer)
    await page.goto('/studio', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Local AI/i }).click();
    const rackBtn = page.getByRole('button', { name: /CPU \/ GPU Rack/i });
    await expect(rackBtn).toBeVisible();
    await rackBtn.click();
    await expect(page.getByText(/Quantized Model Capacitor/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Verify GPU/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('adapts to mobile viewport via OS/device brain with labeled tabs and zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/', '/architecture', '/studio']) {
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);
      const state = await page.evaluate(() => ({
        device: document.documentElement.dataset.device,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(state.device).toBe('mobile');
      expect(state.scrollWidth).toBeLessThanOrEqual(state.innerWidth);
    }

    await expect(page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Home' })).toBeVisible();
    await expect(page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Tools' })).toBeVisible();
    await expect(page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Vibe AI' })).toBeVisible();
    await expect(page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Ask AI' })).toBeVisible();
    await expect(page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Recipes' })).toBeVisible();

    await page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Tools' }).click();
    await expect(page.locator('.mobile-category-strip')).toBeVisible();
    const toolsWidthOk = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(toolsWidthOk).toBe(true);

    await page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Ask AI' }).click();
    await expect(page.getByRole('button', { name: /CPU \/ GPU Rack/i })).toBeVisible();
    await page.locator('.mobile-drawer-backdrop').click({ position: { x: 195, y: 30 } });

    await page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Vibe AI' }).click();
    await expect(page.getByRole('heading', { name: /Vibe Workflow/i })).toBeVisible();
    const vibeWidthOk = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(vibeWidthOk).toBe(true);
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
    expect(swText).toContain('newyear-shell-v16');

    const workerRes = await request.get('/pdf.worker.min.mjs');
    expect(workerRes.status()).toBe(200);
  });

  test('opens real Visual PDF Studio on Sign PDF with signature placement and PDF download (no raw JSON)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/tools/pdf-sign', { waitUntil: 'networkidle' });

    await expect(page.getByRole('button', { name: /Try with Sample PDF/i })).toBeVisible();
    await page.getByRole('button', { name: /Try with Sample PDF/i }).click();

    await expect(page.getByRole('tab', { name: /Sign PDF/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /Place on Page/i })).toBeVisible();
    await page.getByRole('button', { name: /^type$/i }).click();
    await page.getByRole('button', { name: /Place on Page/i }).click();
    await page.getByRole('button', { name: /Save & Apply/i }).click();

    const dlLink = page.locator('a[download$=".signed.pdf"]').first();
    await expect(dlLink).toBeVisible({ timeout: 10000 });
    await expect(page.locator('pre')).toHaveCount(0);
  });

  test('opens Canva-style Design Studio on Photo Editor with visual canvas & PNG export', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/photo-editor', { waitUntil: 'networkidle' });

    await expect(page.getByRole('tab', { name: /Canvas & Frames/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Sample Photo/i }).click();
    await page.getByRole('tab', { name: /Adjust & Filters/i }).click();
    await page.getByRole('button', { name: /Auto-Adjust/i }).click();
    await page.getByRole('button', { name: /Export PNG/i }).click();

    await expect(page.locator('a[download$=".png"]').first()).toBeVisible({ timeout: 10000 });
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noOverflow).toBe(true);
  });

  test('displays interactive Studio arrow onboarding tutorial on first visit and persists completion', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/studio', { waitUntil: 'networkidle' });

    const dialog = page.getByRole('dialog', { name: /Interactive Studio Guide/i });
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.tour-pointer-arrow')).toBeVisible();
    await expect(page.locator('.tour-coach-card')).toContainText('Search & Hover Any Tool');

    // Step 1 -> 5 through Do / Don't / Access instructions
    for (let i = 0; i < 4; i++) {
      await page.getByRole('button', { name: /Next →/i }).click();
    }
    await expect(page.locator('.tour-coach-card')).toContainText('Verify Zero-Upload Proof Anytime');
    await page.getByRole('button', { name: /Start Exploring ✓/i }).click();
    await expect(dialog).toBeHidden();

    // Persists in localStorage & stays re-triggerable from header guide icon
    const stored = await page.evaluate(() => localStorage.getItem('newyear_studio_tour_v1'));
    expect(stored).toBe('done');

    await expect(page.getByRole('button', { name: /Open interactive Studio guide/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Open interactive Studio guide/i }).first().click();
    await expect(dialog).toBeVisible();
  });

  test('runs MediaTimelineStudio Tone & WAV export on mobile without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/tone-generator', { waitUntil: 'networkidle' });

    await expect(page.getByRole('tab', { name: /Tone, Noise & Metronome/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Export Tone WAV/i }).click();
    await expect(page.locator('a[download$=".wav"]').first()).toBeVisible({ timeout: 10000 });
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noOverflow).toBe(true);
  });

  test('runs DocumentWordStudio Business Invoice builder & local PDF export', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/tools/invoice-generator', { waitUntil: 'networkidle' });

    await expect(page.getByRole('tab', { name: /Invoice & Forms/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Subtotal:/i)).toBeVisible();
    await page.getByRole('button', { name: /Save & Download PDF/i }).click();
    await expect(page.locator('a[download$=".pdf"]').first()).toBeVisible({ timeout: 10000 });
  });

  test('runs DataSpreadsheetStudio CSV Chart, Interactive Calculator & PhotoQuill ICO', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/tools/csv-chart', { waitUntil: 'networkidle' });
    await expect(page.getByRole('tab', { name: /Charts & Stats/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/StdDev:/i)).toBeVisible();

    await page.goto('/tools/loan-calculator', { waitUntil: 'networkidle' });
    await expect(page.getByRole('tab', { name: /Calculators/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/\/ mo/i)).toBeVisible();

    await page.goto('/tools/photo-editor', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Adjust & Filters/i }).click();
    await page.getByRole('button', { name: /^Duotone$/i }).click();
    await expect(page.getByRole('button', { name: /^ICO$/i })).toBeVisible();
    await page.getByRole('button', { name: /^ICO$/i }).click();
    await expect(page.locator('a[download$=".ico"]').first()).toBeVisible({ timeout: 10000 });
  });

  test('verifies on-page SEO/AEO/GEO comparison sheets, Qwen/Llama AI hub, and New Year 2027 hub', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/compare', '/ai', '/2027']) {
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(overflow).toBe(true);
    }

    await page.goto('/compare', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.locator('body')).toContainText(/Canva/i);

    await page.goto('/ai', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/Qwen 2\.5/i);
    await expect(page.locator('body')).toContainText(/Llama 3\.2/i);

    await page.goto('/2027', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#ny-2027-countdown')).toContainText(/2027|d /i);
  });

  test('verifies ALL 6 Studio Launchers (incl Media Timeline), Home navigation return & every OpenStudio rail/header button', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/studio', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.setItem('newyear_studio_tour_v1', 'done'));
    await page.reload({ waitUntil: 'networkidle' });

    const studioLaunchers = [
      { card: 'PDF Visual Studio', expectHeading: /Sign PDF/i },
      { card: 'Photo & Canvas', expectHeading: /Photo Editor/i },
      { card: 'Media Timeline', expectHeading: /Audio Trimmer/i },
      { card: 'Docs & Invoices', expectHeading: /Invoice Generator/i },
      { card: 'Sheets & Charts', expectHeading: /CSV Charts/i },
      { card: 'Calc & Dev Studio', expectHeading: /JSON Formatter/i },
    ];

    for (const s of studioLaunchers) {
      await page.locator('.studio-launcher-grid .studio-launcher-card', { hasText: s.card }).click();
      await expect(page.locator('[aria-label="Active Tool Workspace"]')).toContainText(s.expectHeading, { timeout: 10000 });
      // Hit left-rail Home button to verify reliable return to Studio Home
      await page.locator('.studio-rail .rail-item', { hasText: 'Home' }).click();
      await expect(page.getByRole('heading', { name: /What will you create today\?/i })).toBeVisible({ timeout: 5000 });
    }

    // Verify Media Timeline opens Timeline & Audio Editor tab directly
    await page.locator('.studio-launcher-grid').getByRole('button', { name: /Media Timeline/i }).click();
    await expect(page.getByRole('tab', { name: /Timeline & Audio Editor/i })).toBeVisible({ timeout: 10000 });
    // Verify in-card Home button works too
    await page.locator('[aria-label="Active Tool Workspace"]').getByRole('button', { name: /^Home$/i }).click();
    await expect(page.getByRole('heading', { name: /What will you create today\?/i })).toBeVisible();

    // Verify global #forge-file-input stays mounted inside Studios, Projects & Vibe AI
    for (const railLabel of ['Studios', 'Projects', 'Vibe AI']) {
      await page.locator('.studio-rail .rail-item', { hasText: railLabel }).click();
      await expect(page.locator('#forge-file-input')).toHaveCount(1);
    }

    // Verify Mobile Dock Home returns from an open tool back to Studio Home
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/studio', { waitUntil: 'networkidle' });
    await page.locator('.studio-launcher-grid').getByRole('button', { name: /Media Timeline/i }).click();
    await expect(page.getByRole('tab', { name: /Timeline & Audio Editor/i })).toBeVisible({ timeout: 10000 });
    await page.locator('.mobile-app-dock .mobile-dock-tab', { hasText: 'Home' }).click();
    await expect(page.getByRole('heading', { name: /What will you create today\?/i })).toBeVisible();
  });

  test('verifies Batch B/3 upgrades: Date Calc, WCAG Contrast, .docx Word export, Sample Audio & Jump Back In', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });

    // 1. Date & Business Day Calculator + World Clocks
    await page.goto('/tools/date-difference', { waitUntil: 'networkidle' });
    await expect(page.getByRole('tab', { name: /Dates & Timezones/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Working Days \(Mon–Fri\)/i)).toBeVisible();

    // 2. WCAG Contrast & Ratio
    await page.goto('/tools/contrast-checker', { waitUntil: 'networkidle' });
    await expect(page.getByText(/WCAG Contrast:/i)).toBeVisible({ timeout: 10000 });

    // 3. Genuine OOXML .docx export in DocumentWordStudio
    await page.goto('/tools/invoice-generator', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Word \(\.docx\)/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Word \(\.docx\)/i }).click();
    await expect(page.locator('a[download$=".docx"]').first()).toBeVisible({ timeout: 10000 });

    // 4. 1-click Sample Audio Chime + WAV export in MediaTimelineStudio
    await page.goto('/tools/audio-trimmer', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Try Sample Audio/i }).click();
    await expect(page.getByRole('button', { name: /Render & Export Audio \(\.wav\)/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Render & Export Audio \(\.wav\)/i }).click();
    await expect(page.locator('a[download$=".wav"]').first()).toBeVisible({ timeout: 10000 });

    // 5. Return Home in Studio displays Jump Back In strip
    await page.goto('/studio', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.setItem('newyear_studio_tour_v1', 'done'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('.studio-launcher-grid .studio-launcher-card', { hasText: 'PDF Visual Studio' }).click();
    await page.locator('.studio-rail .rail-item', { hasText: 'Home' }).click();
    await expect(page.getByText(/Jump Back In/i)).toBeVisible({ timeout: 5000 });
  });

  test('verifies pro differentiator upgrades across all 6 category studios', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });

    // Photo/Canvas: Tone Curves, Luma Histogram, Magic Solid BG Cutout
    await page.goto('/tools/photo-editor', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Adjust & Filters/i }).click();
    await expect(page.getByText(/Live Luma Histogram/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /Magic Solid BG Cutout/i })).toBeVisible();

    // Media Timeline: Frequency Spectrum & Podcast Voice Enhance
    await page.goto('/tools/audio-trimmer', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Try Sample Audio/i }).click();
    await expect(page.getByRole('button', { name: /Frequency Spectrum/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /Podcast Voice Enhance/i })).toBeVisible();

    // Data & CSV Studio: Health Profile & Markdown Table converter
    await page.goto('/tools/csv-chart', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /Spreadsheet Grid/i }).click();
    await expect(page.getByText(/Health Profile:/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole('tab', { name: /JSON \/ YAML \/ SQL/i }).click();
    await expect(page.getByRole('button', { name: /Markdown Table/i })).toBeVisible();

    // Word & Invoice Studio: Clarity Flesch score & Currency Switcher
    await page.goto('/tools/invoice-generator', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Clarity:/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /^PURCHASE ORDER$/i })).toBeVisible();

    // PDF Visual Studio: Full-doc Search & Split Each Page (.zip)
    await page.goto('/tools/pdf-sign', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Try with Sample PDF/i }).click();
    await page.getByRole('tab', { name: /Pages & Merge/i }).click();
    await expect(page.getByRole('button', { name: /Split Each Page/i })).toBeVisible({ timeout: 10000 });

    // Utilities & Dev Studio: JWT Inspector, Cron explainer & Wi-Fi QR
    await page.goto('/tools/loan-calculator', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /WebCrypto & Dev/i }).click();
    await expect(page.getByRole('button', { name: /Inspect JWT/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('tab', { name: /QR & Barcode/i }).click();
    await expect(page.getByRole('button', { name: /Wi-Fi Network QR/i })).toBeVisible();
  });

  test('verifies audit fixes (h1, 404 noindex, no AdSense on studio) & Popular Visual Templates 1-click launch', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });

    // 1. Static H1 on tool pages & no AdSense script on /studio or /tools/*
    await page.goto('/tools/pdf-compress', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText(/Compress PDF/i);
    await expect(page.locator('script[src*="adsbygoogle.js"]')).toHaveCount(0);

    // 2. 404 has noindex meta
    const res404 = await page.goto('/404', { waitUntil: 'domcontentloaded' });
    expect(res404?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

    // 3. Studio Template Library: Customize + 1-click Launch
    await page.goto('/studio', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.setItem('newyear_studio_tour_v1', 'done'));
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(/Studio Template Library/i)).toBeVisible({ timeout: 10000 });
    await page.locator('.template-visual-card', { hasText: '2027 Product Launch Hero' }).getByRole('button', { name: /Customize/i }).click();
    await page.getByLabel('Template headline').fill('Custom 2027 Hero');
    await page.getByRole('button', { name: /Ocean Glass/i }).click();
    await page.getByRole('button', { name: /Open in Studio →/i }).click();
    await expect(page.locator('[aria-label="Active Tool Workspace"]')).toContainText(/Photo Editor/i, { timeout: 10000 });
    await page.locator('.studio-rail .rail-item', { hasText: 'Home' }).click();
    await page.locator('.template-visual-card', { hasText: 'SaaS Unit Economics & MRR' }).getByRole('button', { name: /Use →/i }).click();
    await expect(page.locator('[aria-label="Active Tool Workspace"]')).toContainText(/CSV Charts/i, { timeout: 10000 });
    await expect(page.getByText(/27600/).first()).toBeVisible();
  });
});

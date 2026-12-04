/**
 * Follow-up: scroll-to-message + Pro PDF/Word export smoke on a live ChatGPT thread.
 */
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');
const outDir = resolve(root, '.e2e-out');
mkdirSync(outDir, { recursive: true });
const userDataDir = resolve(outDir, 'chrome-profile');

const context = await chromium.launchPersistentContext(userDataDir, {
  headless: false,
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--no-first-run',
  ],
  viewport: { width: 1280, height: 900 },
  acceptDownloads: true,
});

const page = context.pages()[0] || (await context.newPage());

// Seed Pro license into extension storage via service worker if possible;
// content script also reads chrome.storage — set via extension page.
const extPages = context.serviceWorkers();
console.log('serviceWorkers', extPages.length);

await page.goto('https://chatgpt.com/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);

const input = page.locator('#prompt-textarea, textarea, [contenteditable="true"][role="textbox"]').first();
await input.waitFor({ state: 'visible', timeout: 20000 });
await input.click();
await page.keyboard.type('scroll-test-alpha', { delay: 15 });
await page.keyboard.press('Enter');
await page.waitForTimeout(4000);
await input.click();
await page.keyboard.type('scroll-test-beta 表格颜色', { delay: 15 });
await page.waitForTimeout(500);
await page.keyboard.press('Enter');
await page.waitForTimeout(6000);

await page.waitForSelector('#chatpilot-root', { timeout: 15000 });

// Force Pro in page by writing storage through the extension background if available.
// Fallback: click PDF anyway (disabled when free) and report.
const result = await page.evaluate(async () => {
  // Try to set license via chrome API from content world — unavailable in page.
  // Instead drive shadow UI.
  const host = document.getElementById('chatpilot-root');
  const root = host?.shadowRoot;
  if (!root) return { ok: false, reason: 'no shadow' };

  root.querySelector('#cp-capsule')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));

  const items = [...root.querySelectorAll('.cp-item')];
  if (!items.length) return { ok: false, reason: 'no items', empty: root.querySelector('.cp-empty')?.textContent };

  // Scroll test: click last item
  const beforeY = window.scrollY;
  items[items.length - 1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 900));
  const afterY = window.scrollY;

  // Check target outline highlight was applied (inline style briefly)
  const msgs = [...document.querySelectorAll('[data-message-role="user"], [data-message-author-role="user"]')];
  const lastUser = msgs[msgs.length - 1];
  const outlined = !!(lastUser && (lastUser.style.outline || lastUser.style.backgroundColor));

  // Export panel
  root.querySelector('#cp-export-btn')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));

  const pdfBtn = root.querySelector('#cp-export-pdf');
  const wordBtn = root.querySelector('#cp-export-word');
  const mdBtn = root.querySelector('#cp-export-md');
  const badge = root.querySelector('#cp-badge')?.textContent;

  let pdfClicked = false;
  let wordClicked = false;
  let mdClicked = false;
  let consoleErrors = [];

  // Listen errors
  // (page-level console collected outside)

  try {
    mdBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    mdClicked = true;
  } catch {}
  try {
    if (pdfBtn && !pdfBtn.disabled) {
      pdfBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      pdfClicked = true;
    }
  } catch {}
  try {
    if (wordBtn && !wordBtn.disabled) {
      wordBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      wordClicked = true;
    }
  } catch {}

  return {
    ok: true,
    itemCount: items.length,
    beforeY,
    afterY,
    outlined,
    badge,
    pdfDisabled: !!pdfBtn?.disabled,
    wordDisabled: !!wordBtn?.disabled,
    pdfClicked,
    wordClicked,
    mdClicked,
    pairs: root.querySelectorAll('.cp-pair').length,
  };
});

console.log(JSON.stringify(result, null, 2));
writeFileSync(resolve(outDir, 'scroll-export.json'), JSON.stringify(result, null, 2));
await page.screenshot({ path: resolve(outDir, 'scroll-export.png') });

await context.close();
process.exit(result.ok && result.itemCount > 0 ? 0 : 2);

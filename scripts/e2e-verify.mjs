/**
 * Headed Chromium + load unpacked ChatPilot extension.
 * Opens chatgpt.com, sends guest prompts when possible, asserts Outline extracts questions.
 */
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');
const outDir = resolve(root, '.e2e-out');
mkdirSync(outDir, { recursive: true });

if (!existsSync(resolve(dist, 'manifest.json'))) {
  console.error('dist/ missing — run npm run build first');
  process.exit(1);
}

const userDataDir = resolve(outDir, 'chrome-profile');
mkdirSync(userDataDir, { recursive: true });

const context = await chromium.launchPersistentContext(userDataDir, {
  headless: false,
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--no-first-run',
    '--disable-default-apps',
  ],
  viewport: { width: 1280, height: 900 },
});

const page = context.pages()[0] || (await context.newPage());
page.setDefaultTimeout(45000);

const log = [];
const note = (m) => {
  console.log(m);
  log.push(m);
};

try {
  await page.goto('https://chatgpt.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // Dismiss cookie / login noise best-effort
  for (const label of ['接受全部', 'Accept all', 'Agree', '同意']) {
    const btn = page.getByRole('button', { name: label });
    if (await btn.count()) {
      await btn.first().click({ timeout: 1500 }).catch(() => {});
    }
  }

  const input = page.locator('#prompt-textarea, textarea, [contenteditable="true"][role="textbox"]').first();
  await input.waitFor({ state: 'visible', timeout: 20000 });

  async function send(text) {
    await input.click();
    await input.fill('');
    // contenteditable / ProseMirror variants
    const tag = await input.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'textarea') {
      await input.fill(text);
    } else {
      await page.keyboard.type(text, { delay: 20 });
    }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(3500);
  }

  await send('1+1=?');
  await page.waitForTimeout(2000);
  await send('用表格列出3种颜色并附一段JS代码');
  await page.waitForTimeout(5000);

  // Probe DOM roles regardless of connection success
  const domProbe = await page.evaluate(() => {
    const roles = [...document.querySelectorAll('[data-message-role], [data-message-author-role]')].map(
      (el) => ({
        role:
          el.getAttribute('data-message-role') || el.getAttribute('data-message-author-role'),
        text: (el.textContent || '').trim().slice(0, 60),
        id: el.id,
        recovery: el.hasAttribute('data-conversation-recovery'),
      }),
    );
    return { url: location.href, roles };
  });
  note('DOM probe: ' + JSON.stringify(domProbe, null, 2));

  // Wait for ChatPilot host
  await page.waitForSelector('#chatpilot-root', { timeout: 15000 }).catch(() => null);
  const hostExists = await page.$('#chatpilot-root');
  note(hostExists ? '✓ #chatpilot-root mounted' : '✗ #chatpilot-root missing');

  // Interact with Shadow DOM
  const shadowResult = await page.evaluate(async () => {
    const host = document.getElementById('chatpilot-root');
    if (!host?.shadowRoot) return { ok: false, reason: 'no shadow' };
    const root = host.shadowRoot;
    const capsule = root.querySelector('#cp-capsule');
    capsule?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));

    const items = [...root.querySelectorAll('.cp-item')].map((el) => el.textContent?.trim());
    const empty = root.querySelector('.cp-empty')?.textContent?.trim() || null;
    const count = root.querySelector('#cp-count')?.textContent?.trim();

    // Filter test
    const search = root.querySelector('#cp-search');
    if (search) {
      search.value = '1+1';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((r) => setTimeout(r, 200));
    const filtered = [...root.querySelectorAll('.cp-item')].map((el) => el.textContent?.trim());

    // Clear filter & open export
    if (search) {
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }
    root.querySelector('#cp-export-btn')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const pairs = root.querySelectorAll('.cp-pair').length;
    const exportOpen = root.querySelector('#cp-export')?.classList.contains('open');

    // Trigger markdown export (no throw)
    let mdOk = false;
    try {
      root.querySelector('#cp-export-md')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      mdOk = true;
    } catch (e) {
      mdOk = false;
    }

    return {
      ok: true,
      items,
      empty,
      count,
      filtered,
      pairs,
      exportOpen,
      mdOk,
    };
  });

  note('Shadow UI: ' + JSON.stringify(shadowResult, null, 2));

  await page.screenshot({ path: resolve(outDir, 'chatgpt-outline.png'), fullPage: true });
  note('Screenshot: .e2e-out/chatgpt-outline.png');

  const users = (shadowResult.items || []).length;
  const pass =
    shadowResult.ok &&
    users > 0 &&
    !/No questions yet/i.test(shadowResult.empty || '') &&
    shadowResult.exportOpen &&
    shadowResult.mdOk;

  if (!pass) {
    note('FAIL criteria not met');
    writeFileSync(resolve(outDir, 'log.txt'), log.join('\n'));
    await context.close();
    process.exit(2);
  }

  note('PASS: Outline lists questions, filter/export reachable');
  writeFileSync(resolve(outDir, 'log.txt'), log.join('\n'));
  await context.close();
  process.exit(0);
} catch (err) {
  note('ERROR: ' + (err?.stack || err));
  writeFileSync(resolve(outDir, 'log.txt'), log.join('\n'));
  await page.screenshot({ path: resolve(outDir, 'error.png') }).catch(() => {});
  await context.close();
  process.exit(1);
}

/**
 * Multi-platform smoke: load unpacked extension, visit each host,
 * assert ChatPilot mounts, optionally send a probe and read Outline items.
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

const PLATFORMS = [
  { id: 'chatgpt', url: 'https://chatgpt.com/', send: true },
  { id: 'claude', url: 'https://claude.ai/new', send: true },
  { id: 'gemini', url: 'https://gemini.google.com/app', send: true },
  { id: 'perplexity', url: 'https://www.perplexity.ai/', send: true },
  { id: 'copilot', url: 'https://copilot.microsoft.com/', send: true },
  { id: 'grok', url: 'https://grok.com/', send: true },
  { id: 'poe', url: 'https://poe.com/', send: false },
  { id: 'mistral', url: 'https://chat.mistral.ai/', send: true },
  { id: 'deepseek', url: 'https://chat.deepseek.com/', send: true },
  { id: 'kimi', url: 'https://kimi.moonshot.cn/', send: true },
  { id: 'doubao', url: 'https://www.doubao.com/chat/', send: true },
  { id: 'tongyi', url: 'https://tongyi.aliyun.com/qianwen/', send: true },
  { id: 'chatglm', url: 'https://chatglm.cn/', send: true },
  { id: 'yuanbao', url: 'https://yuanbao.tencent.com/', send: true },
  { id: 'wenxin', url: 'https://yiyan.baidu.com/', send: true },
];

const INPUT_SELECTORS = [
  '#prompt-textarea',
  'textarea#chat-input',
  'textarea[data-testid="chat_input_input"]',
  'textarea[data-testid="composer-input"]',
  'textarea#userInput',
  'textarea[placeholder*="Ask"]',
  'textarea[placeholder*="Message"]',
  'textarea[placeholder*="消息"]',
  'textarea[placeholder*="输入"]',
  'textarea[placeholder*="问"]',
  'div[contenteditable="true"][role="textbox"]',
  '[contenteditable="true"][role="textbox"]',
  'div.ql-editor[contenteditable="true"]',
  'rich-textarea [contenteditable="true"]',
  'div.ProseMirror[contenteditable="true"]',
  'div.tiptap[contenteditable="true"]',
  'div.chat-input-editor',
  'textarea',
];

function classifyBlocker(text) {
  const t = (text || '').toLowerCase();
  if (/login|sign in|登录|註冊|注册|sign up|auth|verify you|人机|captcha|cloudflare|access denied|403|请先登录/.test(t)) {
    return 'auth_or_botwall';
  }
  if (/err_|failed to load|proxy|timeout|this site can.t be reached|连接失败/.test(t)) {
    return 'network';
  }
  return null;
}

async function findInput(page) {
  for (const sel of INPUT_SELECTORS) {
    const loc = page.locator(sel).first();
    if (await loc.count()) {
      try {
        if (await loc.isVisible({ timeout: 800 })) return loc;
      } catch {
        /* continue */
      }
    }
  }
  return null;
}

async function trySend(page, text) {
  const input = await findInput(page);
  if (!input) return { sent: false, reason: 'no_input' };
  try {
    await input.click({ timeout: 3000 });
    const tag = await input.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'textarea' || tag === 'input') {
      await input.fill(text);
    } else {
      await page.keyboard.type(text, { delay: 12 });
    }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(4500);
    return { sent: true };
  } catch (e) {
    return { sent: false, reason: String(e.message || e).slice(0, 120) };
  }
}

async function readChatPilot(page) {
  return page.evaluate(async () => {
    const host = document.getElementById('chatpilot-root');
    if (!host) return { mounted: false };
    const root = host.shadowRoot;
    if (!root) return { mounted: true, shadow: false };

    // open drawer
    root.querySelector('#cp-capsule')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 250));

    const items = [...root.querySelectorAll('.cp-item')].map((el) =>
      (el.textContent || '').replace(/\s+/g, ' ').trim(),
    );
    const empty = root.querySelector('.cp-empty')?.textContent?.trim() || null;
    const platform = root.querySelector('#cp-platform')?.textContent?.trim() || null;
    const count = root.querySelector('#cp-count')?.textContent?.trim() || null;

    // DOM role probe independent of UI
    const roleNodes = document.querySelectorAll(
      '[data-message-author-role], [data-message-role], [data-role="user"], [data-role="assistant"], user-query, model-response, [data-content="user"], [data-content="assistant"], [data-testid="user-message"], [data-testid="assistant-message"]',
    ).length;

    return {
      mounted: true,
      shadow: true,
      items,
      empty,
      platform,
      count,
      roleNodes,
      bodySnippet: (document.body?.innerText || '').slice(0, 280),
    };
  });
}

const context = await chromium.launchPersistentContext(resolve(outDir, 'platforms-profile'), {
  headless: false,
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--no-first-run',
    '--disable-default-apps',
  ],
  viewport: { width: 1280, height: 900 },
  ignoreHTTPSErrors: true,
});

const results = [];

for (const p of PLATFORMS) {
  const page = await context.newPage();
  const row = {
    id: p.id,
    url: p.url,
    ok: false,
    mounted: false,
    questions: 0,
    platformLabel: null,
    status: 'unknown',
    detail: '',
  };

  try {
    const resp = await page.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);

    const status = resp?.status?.() ?? 0;
    const title = await page.title().catch(() => '');
    const bodyText = await page.locator('body').innerText().catch(() => '');
    const blocker = classifyBlocker(`${title}\n${bodyText}`);

    // Wait for extension host (attached — host itself may be 0x0)
    await page.waitForSelector('#chatpilot-root', { state: 'attached', timeout: 12000 }).catch(() => null);

    let ui = await readChatPilot(page);

    if (p.send && ui.mounted && (ui.items?.length || 0) === 0 && !blocker) {
      const send = await trySend(page, `ChatPilot smoke ${p.id} 1+1=?`);
      row.detail += `send=${JSON.stringify(send)}; `;
      await page.waitForTimeout(2500);
      ui = await readChatPilot(page);
    }

    row.mounted = !!ui.mounted;
    row.questions = ui.items?.length || 0;
    row.platformLabel = ui.platform || null;

    if (!ui.mounted) {
      row.status = blocker || (status >= 400 ? `http_${status}` : 'not_mounted');
      row.detail += (ui.bodySnippet || bodyText || '').slice(0, 160);
    } else if (row.questions > 0) {
      row.ok = true;
      row.status = 'pass_with_messages';
      row.detail += `items=${JSON.stringify(ui.items.slice(0, 3))}`;
    } else if (blocker) {
      row.status = blocker;
      row.detail += `mounted but empty; likely ${blocker}`;
      // Mounted adapter is still a partial pass for smoke
      row.ok = true;
      row.status = `mounted_${blocker}`;
    } else {
      row.status = 'mounted_no_messages';
      row.detail += `empty="${ui.empty || ''}"; roleNodes=${ui.roleNodes}`;
      // Mount without messages on blank new-chat is acceptable if roleNodes=0
      row.ok = ui.roleNodes === 0;
      if (row.ok) row.status = 'mounted_empty_chat';
    }

    await page.screenshot({ path: resolve(outDir, `plat-${p.id}.png`), fullPage: false }).catch(() => {});
  } catch (e) {
    row.status = 'error';
    row.detail = String(e?.message || e).slice(0, 200);
  }

  results.push(row);
  console.log(
    `${row.ok ? '✓' : '✗'} ${p.id.padEnd(12)} ${row.status.padEnd(24)} q=${row.questions} ${row.platformLabel || ''} | ${row.detail.slice(0, 100)}`,
  );
  await page.close().catch(() => {});
}

await context.close();

const summary = {
  passed: results.filter((r) => r.ok).length,
  failed: results.filter((r) => !r.ok).length,
  results,
};
writeFileSync(resolve(outDir, 'platforms-report.json'), JSON.stringify(summary, null, 2));
console.log('\n=== SUMMARY ===');
console.log(`passed=${summary.passed} failed=${summary.failed}`);
console.log(`report: .e2e-out/platforms-report.json`);

process.exit(summary.failed ? 2 : 0);

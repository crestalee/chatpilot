/**
 * Deep verification with Clash-aware routing:
 * - International sites: use system/Clash proxy (default)
 * - Domestic CN sites: Chromium --no-proxy-server (direct)
 *
 * Checks: extension mount + fixture DOM extraction into Outline.
 * Also tries a real ChatGPT guest send when possible.
 */
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const outDir = resolve(root, '.e2e-out');
mkdirSync(outDir, { recursive: true });

const FIXTURES = {
  chatgpt: `<ol data-conversation-transcript><li data-message-role="user" id="fx-u1"><p data-user-message-copy>FX-ChatGPT 提问一</p></li><li data-message-role="assistant" id="fx-a1"><div data-assistant-markdown>答：2</div></li></ol>`,
  claude: `<div data-testid="user-message">FX-Claude 提问一</div><div data-testid="assistant-message" class="font-claude-message">Claude 回答</div>`,
  gemini: `<user-query><div class="query-text">FX-Gemini 提问一</div></user-query><model-response><div class="model-response-text">Gemini 回答</div></model-response>`,
  perplexity: `<div data-testid="user-message">FX-Perplexity 提问一</div><div data-testid="answer-content"><div data-renderer="lm" class="prose">Perplexity 回答</div></div>`,
  copilot: `<div data-content="user"><div data-content="user-message">FX-Copilot 提问一</div></div><div data-content="assistant" data-testid="copilot-message-div"><div data-testid="markdown-reply">Copilot 回答</div></div>`,
  grok: `<div data-testid="user-message">FX-Grok 提问一</div><div data-testid="assistant-message"><div class="response-content-markdown">Grok 回答</div></div>`,
  poe: `<div class="ChatMessage Message_human Message_row">FX-Poe 提问一</div><div class="ChatMessage Message_bot Message_row"><div class="Markdown">Poe 回答</div></div>`,
  mistral: `<div data-message-author-role="user">FX-Mistral 提问一</div><div data-message-author-role="assistant">Mistral 回答</div>`,
  deepseek: `<div data-message-author-role="user">FX-DeepSeek 提问一</div><div data-message-author-role="assistant"><div class="ds-markdown">DeepSeek 回答</div></div>`,
  kimi: `<div data-testid="chat-message" data-role="user" class="message-item-user">FX-Kimi 提问一</div><div data-testid="chat-message" data-role="assistant" class="message-item-assistant"><div class="markdown">Kimi 回答</div></div>`,
  doubao: `<div data-testid="user_message_block" class="message-block-user"><div data-testid="message_text_content">FX-豆包 提问一</div></div><div data-testid="bot_message_block" class="message-block-bot"><div data-testid="message_text_content">豆包回答</div></div>`,
  tongyi: `<div class="questionItem userMsg">FX-通义 提问一</div><div class="answerItem botMsg"><div class="tongyi-markdown">通义回答</div></div>`,
  chatglm: `<div data-testid="user-message">FX-智谱 提问一</div><div data-testid="assistant-message"><div class="markdown-body">智谱回答</div></div>`,
  yuanbao: `<div class="agent-chat__list__item__human">FX-元宝 提问一</div><div class="agent-chat__list__item__ai"><div class="hyc-content-text">元宝回答</div></div>`,
  wenxin: `<div class="question-wrap chat-question">FX-文心 提问一</div><div class="answer-wrap chat-answer"><div class="custom-html">文心回答</div></div>`,
};

const INTL = [
  { id: 'chatgpt', url: 'https://chatgpt.com/' },
  { id: 'claude', url: 'https://claude.ai/new' },
  { id: 'gemini', url: 'https://gemini.google.com/app' },
  { id: 'perplexity', url: 'https://www.perplexity.ai/' },
  { id: 'copilot', url: 'https://copilot.microsoft.com/' },
  { id: 'grok', url: 'https://grok.com/' },
  { id: 'poe', url: 'https://poe.com/' },
  { id: 'mistral', url: 'https://chat.mistral.ai/' },
];

const CN = [
  { id: 'deepseek', url: 'https://chat.deepseek.com/' },
  { id: 'kimi', url: 'https://kimi.moonshot.cn/' },
  { id: 'doubao', url: 'https://www.doubao.com/chat/' },
  { id: 'tongyi', url: 'https://tongyi.aliyun.com/qianwen/' },
  { id: 'chatglm', url: 'https://chatglm.cn/' },
  { id: 'yuanbao', url: 'https://yuanbao.tencent.com/' },
  { id: 'wenxin', url: 'https://yiyan.baidu.com/' },
];

async function launch(profileName, { direct = false } = {}) {
  const args = [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--no-first-run',
    '--disable-default-apps',
  ];
  if (direct) args.push('--no-proxy-server');

  return chromium.launchPersistentContext(resolve(outDir, profileName), {
    headless: false,
    args,
    viewport: { width: 1280, height: 860 },
    ignoreHTTPSErrors: true,
  });
}

async function openUi(page) {
  return page.evaluate(async () => {
    const root = document.getElementById('chatpilot-root')?.shadowRoot;
    if (!root) return null;
    root.querySelector('#cp-capsule')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    return {
      platform: root.querySelector('#cp-platform')?.textContent?.trim() || null,
      items: [...root.querySelectorAll('.cp-item')].map((e) =>
        (e.textContent || '').replace(/\s+/g, ' ').trim(),
      ),
      count: root.querySelector('#cp-count')?.textContent || null,
      empty: root.querySelector('.cp-empty')?.textContent?.trim() || null,
    };
  });
}

async function injectFixture(page, html) {
  await page.evaluate((h) => {
    document.getElementById('chatpilot-fixture')?.remove();
    const box = document.createElement('div');
    box.id = 'chatpilot-fixture';
    box.setAttribute('data-chatpilot-fixture', '1');
    box.innerHTML = h;
    (document.querySelector('main') || document.body).appendChild(box);
  }, html);
  await page.waitForTimeout(1500);
  return openUi(page);
}

async function runBatch(sites, { direct, profile }) {
  const context = await launch(profile, { direct });
  const rows = [];

  for (const site of sites) {
    const page = await context.newPage();
    const row = {
      id: site.id,
      url: site.url,
      direct,
      reachable: false,
      mounted: false,
      fixtureHit: false,
      platformLabel: null,
      items: [],
      detail: '',
    };

    try {
      const resp = await page.goto(site.url, {
        waitUntil: 'domcontentloaded',
        timeout: 50000,
      });
      const status = resp?.status?.() ?? 0;
      row.reachable = status > 0 && status < 500;
      await page.waitForTimeout(2800);
      await page
        .waitForSelector('#chatpilot-root', { state: 'attached', timeout: 15000 })
        .catch(() => null);

      const before = await openUi(page);
      row.mounted = !!before;
      row.platformLabel = before?.platform || null;

      const fx = FIXTURES[site.id];
      if (!fx) {
        row.detail = 'missing fixture html';
      } else if (!row.mounted) {
        row.detail = `not mounted; http=${status}`;
      } else {
        const ui = await injectFixture(page, fx);
        row.items = ui?.items || [];
        row.fixtureHit = row.items.some(
          (t) => /FX-|提问一/.test(t) || t.includes(site.id),
        );
        // also accept truncated outline text
        if (!row.fixtureHit) {
          row.fixtureHit = row.items.some((t) => /ChatGPT|Claude|Gemini|提问/.test(t));
        }
        row.detail = `items=${JSON.stringify(row.items)}`;
      }

      await page
        .screenshot({ path: resolve(outDir, `fx-${site.id}.png`) })
        .catch(() => {});
    } catch (e) {
      row.detail = String(e?.message || e).slice(0, 220);
    }

    rows.push(row);
    console.log(
      `${row.fixtureHit ? '✓' : '✗'} ${site.id.padEnd(11)} mount=${row.mounted} reach=${row.reachable} label=${row.platformLabel || '-'} | ${row.detail.slice(0, 140)}`,
    );
    await page.close().catch(() => {});
  }

  await context.close();
  return rows;
}

async function realChatgptViaProxy() {
  const context = await launch('real-chatgpt', { direct: false });
  const page = await context.newPage();
  try {
    await page.goto('https://chatgpt.com/', {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForTimeout(3000);
    const input = page
      .locator(
        '#prompt-textarea, [contenteditable="true"][role="textbox"], textarea',
      )
      .first();
    await input.waitFor({ state: 'visible', timeout: 25000 });
    await input.click();
    await page.keyboard.type('E2E-REAL 3+3=?', { delay: 18 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(7000);
    await page
      .waitForSelector('#chatpilot-root', { state: 'attached', timeout: 15000 })
      .catch(() => null);
    const ui = await openUi(page);
    const ok = (ui?.items || []).some((t) => /3\+3|E2E-REAL/.test(t));
    await page.screenshot({ path: resolve(outDir, 'real-chatgpt.png') }).catch(() => {});
    await context.close();
    return { ok, ui };
  } catch (e) {
    await context.close();
    return { ok: false, error: String(e?.message || e).slice(0, 240) };
  }
}

console.log('=== INTL (via Clash/system proxy) ===');
const intlRows = await runBatch(INTL, { direct: false, profile: 'fx-intl' });

console.log('\n=== CN (direct, skip Clash) ===');
const cnRows = await runBatch(CN, { direct: true, profile: 'fx-cn' });

console.log('\n=== REAL ChatGPT send ===');
const real = await realChatgptViaProxy();
console.log('REAL', real.ok ? 'PASS' : 'FAIL', real.ui || real.error);

const all = [...intlRows, ...cnRows];
const report = {
  realChatgpt: real,
  summary: {
    fixturePass: all.filter((r) => r.fixtureHit).length,
    fixtureFail: all.filter((r) => !r.fixtureHit).length,
    mounted: all.filter((r) => r.mounted).length,
    reachable: all.filter((r) => r.reachable).length,
    total: all.length,
  },
  intl: intlRows,
  cn: cnRows,
};

writeFileSync(resolve(outDir, 'fixture-report.json'), JSON.stringify(report, null, 2));
console.log('\nSUMMARY', report.summary);

const criticalFail = all.filter((r) => r.reachable && r.mounted && !r.fixtureHit);
process.exit(criticalFail.length === 0 && real.ok ? 0 : 2);

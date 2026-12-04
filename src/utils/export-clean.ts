import type { ChatMessage } from '../adapters';

const JUNK_SELECTORS = [
  'button',
  'svg',
  'script',
  'style',
  'nav',
  'iframe',
  'form',
  'input',
  'textarea',
  'img',
  'video',
  'audio',
  '[role="button"]',
  '[hidden]',
  '[aria-hidden="true"]',
  '.sr-only',
  '[class*="sr-only"]',
  '[data-message-actions]',
  '[data-user-message-actions]',
  '[data-assistant-message-actions]',
  '[data-copy-message]',
  '[data-share-message]',
  '[data-message-intervention]',
  '[data-d-component="badge"]',
  '[data-d-component="favicon"]',
  '[data-d-component="popover-trigger"]',
  '[data-testid*="citation"]',
  '[class*="citation"]',
  '[class*="Citation"]',
];

const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'HR',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'LI',
  'STRONG',
  'B',
  'EM',
  'I',
  'A',
  'CODE',
  'PRE',
  'BLOCKQUOTE',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'TH',
  'TD',
  'SPAN',
  'DIV',
]);

function decodeEntities(html: string): string {
  const ta = document.createElement('textarea');
  ta.innerHTML = html;
  return ta.value;
}

function stripSpeechLabels(text: string): string {
  return text
    .replace(/^(ChatGPT|Claude|Gemini|Grok|Copilot|DeepSeek|Kimi|豆包|通义|文心|元宝|智谱)\s*(said|说)\s*[:：]?\s*/gim, '')
    .replace(/^You said:\s*/gim, '')
    .replace(/^你说：\s*/gim, '')
    .trim();
}

/** Remove chrome chrome / citations / sr-only before any conversion. */
export function scrubHostHtml(html: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  wrap.querySelectorAll(JUNK_SELECTORS.join(',')).forEach((n) => n.remove());

  // Drop "ChatGPT said" style attribution headings
  wrap.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((h) => {
    const t = (h.textContent || '').trim();
    if (/^(ChatGPT|Claude|Gemini|Grok|Copilot|You)\s*(said)?/i.test(t) && t.length < 40) {
      h.remove();
    }
  });

  // Preserve language-* on code/pre before wiping classes
  wrap.querySelectorAll('pre, code').forEach((el) => {
    const cls = (el.getAttribute('class') || '').toString();
    const lang = (cls.match(/language-([\w+-]+)/i) || cls.match(/lang(?:uage)?-([\w+-]+)/i) || [])[1];
    if (lang) el.setAttribute('data-cp-lang', lang);
  });

  wrap.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const n = attr.name;
      if (
        n === 'style' ||
        n === 'class' ||
        n === 'id' ||
        n.startsWith('data-') ||
        n.startsWith('aria-') ||
        /^on/i.test(n)
      ) {
        if (
          n === 'href' ||
          n === 'colspan' ||
          n === 'rowspan' ||
          n === 'scope' ||
          n === 'lang' ||
          n === 'data-cp-lang'
        ) {
          return;
        }
        el.removeAttribute(n);
      }
    });
  });

  return wrap;
}

/** Serialize to semantic-only HTML suitable for print / Word. */
export function toCleanHtml(html: string): string {
  const root = scrubHostHtml(html);

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName;

    if (!ALLOWED_TAGS.has(tag)) {
      return Array.from(el.childNodes).map(walk).join('');
    }

    if (tag === 'BR') return '<br/>';
    if (tag === 'HR') return '<hr/>';

    if (tag === 'A') {
      const href = el.getAttribute('href') || '';
      const inner = Array.from(el.childNodes).map(walk).join('');
      if (!href || href.startsWith('javascript:')) return inner;
      return `<a href="${escapeAttr(href)}">${inner}</a>`;
    }

    if (tag === 'SPAN') {
      return Array.from(el.childNodes).map(walk).join('');
    }

    if (tag === 'DIV') {
      const inner = Array.from(el.childNodes).map(walk).join('');
      // Prefer paragraphs for leaf text blocks
      if (!el.querySelector('p,ul,ol,table,pre,h1,h2,h3,h4,h5,h6')) {
        const t = (el.textContent || '').trim();
        if (!t) return '';
        return `<p>${inner}</p>`;
      }
      return inner;
    }

    if (tag === 'PRE') {
      const code = el.querySelector('code');
      const lang =
        el.getAttribute('data-cp-lang') ||
        code?.getAttribute('data-cp-lang') ||
        '';
      const raw = code?.textContent || el.textContent || '';
      return `<pre class="code"><code${lang ? ` class="language-${escapeAttr(lang)}"` : ''}>${escapeHtml(raw.replace(/\n$/, ''))}</code></pre>`;
    }

    if (tag === 'CODE' && el.parentElement?.tagName !== 'PRE') {
      return `<code>${escapeHtml(el.textContent || '')}</code>`;
    }

    const inner = Array.from(el.childNodes).map(walk).join('');
    const lower = tag.toLowerCase();
    if (!inner.trim() && !['TD', 'TH', 'TR'].includes(tag)) return '';
    return `<${lower}>${inner}</${lower}>`;
  };

  let out = Array.from(root.childNodes).map(walk).join('');
  out = out.replace(/(<p>\s*<\/p>)+/g, '');
  out = out.replace(/\n{3,}/g, '\n\n');
  return out.trim();
}

function cellText(cell: Element): string {
  return (cell.textContent || '').replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
}

function tableToMarkdown(table: HTMLTableElement): string {
  const rows = Array.from(table.querySelectorAll('tr'));
  if (!rows.length) return '';
  const matrix = rows.map((tr) =>
    Array.from(tr.querySelectorAll('th,td')).map((c) => cellText(c)),
  );
  const width = Math.max(...matrix.map((r) => r.length), 1);
  const normalized = matrix.map((r) => {
    const copy = [...r];
    while (copy.length < width) copy.push('');
    return copy;
  });
  const header = normalized[0];
  const sep = header.map(() => '---');
  const body = normalized.slice(1);
  return [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
}

/** Convert scrubbed host HTML → clean Markdown. */
export function toCleanMarkdown(html: string): string {
  const wrap = scrubHostHtml(html);

  wrap.querySelectorAll('pre').forEach((pre) => {
    const code = pre.querySelector('code');
    const cls = code?.className || pre.className || '';
    const lang =
      (cls.match(/language-([\w+-]+)/i) || cls.match(/lang(?:uage)?-([\w+-]+)/i) || [])[1] || '';
    const raw = code?.textContent || pre.textContent || '';
    pre.replaceWith(
      document.createTextNode(`\n\n\`\`\`${lang}\n${raw.replace(/\n$/, '')}\n\`\`\`\n\n`),
    );
  });

  wrap.querySelectorAll('code').forEach((code) => {
    code.replaceWith(document.createTextNode(`\`${code.textContent || ''}\``));
  });

  wrap.querySelectorAll('table').forEach((table) => {
    table.replaceWith(
      document.createTextNode(`\n\n${tableToMarkdown(table as HTMLTableElement)}\n\n`),
    );
  });

  for (let i = 6; i >= 1; i--) {
    wrap.querySelectorAll(`h${i}`).forEach((h) => {
      const t = stripSpeechLabels((h.textContent || '').trim());
      if (!t) {
        h.remove();
        return;
      }
      h.replaceWith(document.createTextNode(`\n\n${'#'.repeat(Math.min(i + 1, 6))} ${t}\n\n`));
    });
  }

  wrap.querySelectorAll('strong,b').forEach((el) => {
    el.replaceWith(document.createTextNode(`**${el.textContent || ''}**`));
  });
  wrap.querySelectorAll('em,i').forEach((el) => {
    el.replaceWith(document.createTextNode(`*${el.textContent || ''}*`));
  });
  wrap.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const t = a.textContent || href;
    a.replaceWith(document.createTextNode(href && !href.startsWith('javascript:') ? `[${t}](${href})` : t));
  });
  wrap.querySelectorAll('li').forEach((li) => {
    const t = (li.textContent || '').trim();
    li.replaceWith(document.createTextNode(t ? `\n- ${t}` : ''));
  });
  wrap.querySelectorAll('br').forEach((br) => br.replaceWith(document.createTextNode('\n')));
  wrap.querySelectorAll('blockquote').forEach((bq) => {
    const t = (bq.textContent || '').trim().replace(/\n/g, '\n> ');
    bq.replaceWith(document.createTextNode(`\n\n> ${t}\n\n`));
  });
  wrap.querySelectorAll('p').forEach((p) => {
    const t = (p.textContent || '').trim();
    p.replaceWith(document.createTextNode(t ? `\n\n${t}\n\n` : ''));
  });

  let text = decodeEntities(wrap.textContent || '');
  text = stripSpeechLabels(text);
  text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return text;
}

export function messageBodyMarkdown(msg: ChatMessage): string {
  if (msg.html && /<[^>]+>/.test(msg.html)) {
    const md = toCleanMarkdown(msg.html);
    if (md) return md;
  }
  return stripSpeechLabels(msg.text || '');
}

export function messageBodyHtml(msg: ChatMessage): string {
  if (msg.html && /<[^>]+>/.test(msg.html)) {
    const html = toCleanHtml(msg.html);
    if (html) return html;
  }
  const text = stripSpeechLabels(msg.text || '');
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
    .join('\n');
}

export function roleLabel(role: ChatMessage['role']): string {
  return role === 'user' ? '用户' : '助手';
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/'/g, '&#39;');
}

/** Shared print / Word document chrome. */
export function buildDocumentShell(opts: {
  title: string;
  platform: string;
  bodyHtml: string;
  kind: 'print' | 'word';
}): string {
  const { title, platform, bodyHtml, kind } = opts;
  const isPrint = kind === 'print';

  const wordMeta = kind === 'word'
    ? `<!--[if gte mso 9]><xml>
 <w:WordDocument>
  <w:View>Print</w:View>
  <w:Zoom>100</w:Zoom>
  <w:DoNotOptimizeForBrowser/>
 </w:WordDocument>
</xml><![endif]-->`
    : '';

  const printScript = isPrint
    ? `<script>
  window.addEventListener('load', function () {
    setTimeout(function () {
      try { window.focus(); window.print(); } catch (e) {}
    }, 400);
  });
</script>`
    : '';

  return `<!DOCTYPE html>
<html lang="zh-CN" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8"/>
<meta name="color-scheme" content="light only"/>
<title>${escapeHtml(title)}</title>
${wordMeta}
<style>
  :root { color-scheme: light only; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff !important;
    background-color: #ffffff !important;
    color: #1a1a1a !important;
  }
  body {
    padding: 40px 48px;
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
    font-size: 11.5pt;
    line-height: 1.7;
  }
  .doc-header {
    margin: 0 0 28px;
    padding-bottom: 16px;
    border-bottom: 2px solid #111;
  }
  .doc-header h1 {
    margin: 0 0 8px;
    font-size: 22pt;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #111 !important;
  }
  .doc-header .meta {
    margin: 0;
    color: #666 !important;
    font-size: 10pt;
  }
  .turn {
    margin: 0 0 28px;
    page-break-inside: avoid;
  }
  .turn-label {
    display: inline-block;
    margin: 0 0 10px;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 10pt;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .turn-user .turn-label {
    background: #e8f1ff;
    color: #0b57d0 !important;
  }
  .turn-assistant .turn-label {
    background: #eaf7ef;
    color: #0f7b3a !important;
  }
  .turn-body { color: #1a1a1a !important; }
  .turn-body > *:first-child { margin-top: 0; }
  .turn-body > *:last-child { margin-bottom: 0; }
  .turn-body p { margin: 0 0 0.85em; }
  .turn-body h1, .turn-body h2, .turn-body h3, .turn-body h4 {
    margin: 1.1em 0 0.45em;
    line-height: 1.35;
    color: #111 !important;
  }
  .turn-body h3 { font-size: 13pt; }
  .turn-body h4 { font-size: 12pt; }
  .turn-body ul, .turn-body ol {
    margin: 0.4em 0 0.9em;
    padding-left: 1.4em;
  }
  .turn-body li { margin: 0.2em 0; }
  .turn-body strong { font-weight: 700; }
  .turn-body a { color: #0b57d0; text-decoration: underline; }
  .turn-body pre, .turn-body pre.code {
    margin: 0.8em 0;
    padding: 12px 14px;
    background: #f5f5f5 !important;
    border: 1px solid #d9d9d9 !important;
    border-radius: 8px;
    white-space: pre-wrap !important;
    word-break: break-word !important;
    overflow-wrap: anywhere !important;
    font-family: "SF Mono", Menlo, Consolas, monospace;
    font-size: 9.5pt;
    line-height: 1.5;
  }
  .turn-body code {
    font-family: "SF Mono", Menlo, Consolas, monospace;
    font-size: 0.92em;
  }
  .turn-body :not(pre) > code {
    padding: 0.1em 0.35em;
    background: #f0f0f0 !important;
    border-radius: 4px;
  }
  .turn-body table {
    width: 100%;
    border-collapse: collapse;
    margin: 0.9em 0;
    font-size: 10.5pt;
  }
  .turn-body th, .turn-body td {
    border: 1px solid #bbb !important;
    padding: 8px 10px;
    vertical-align: top;
    text-align: left;
    color: #1a1a1a !important;
    background: #fff !important;
  }
  .turn-body th { background: #f3f3f3 !important; font-weight: 700; }
  .turn-body blockquote {
    margin: 0.8em 0;
    padding: 0.2em 0 0.2em 1em;
    border-left: 3px solid #ccc;
    color: #444 !important;
  }
  button, [role="button"], nav, form { display: none !important; }
  @media print {
    body { padding: 14mm; }
    a[href]::after { content: ""; }
  }
</style>
</head>
<body>
  <header class="doc-header">
    <h1>${escapeHtml(title)}</h1>
    <p class="meta">导出自 ${escapeHtml(platform)} · ChatPilot${isPrint ? ' · 打印为 PDF' : ''}</p>
  </header>
  ${bodyHtml}
  ${printScript}
</body>
</html>`;
}

export function buildTurnsHtml(messages: ChatMessage[]): string {
  return messages
    .map((m) => {
      const label = roleLabel(m.role);
      const body = messageBodyHtml(m);
      return `<section class="turn turn-${m.role}"><div class="turn-label">${label}</div><div class="turn-body">${body}</div></section>`;
    })
    .join('\n');
}

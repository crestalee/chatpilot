import type { MessageRole } from './types';

export function textOf(el: Element | null | undefined): string {
  return (el?.textContent || '').replace(/\u00a0/g, ' ').trim();
}

export function hostMatches(hosts: string[]): boolean {
  const h = location.hostname.replace(/^www\./, '');
  return hosts.some((raw) => {
    const want = raw.replace(/^www\./, '');
    return h === want || h.endsWith(`.${want}`);
  });
}

export function dedupeOutermost(nodes: HTMLElement[]): HTMLElement[] {
  return nodes.filter((el) => !nodes.some((o) => o !== el && o.contains(el)));
}

export function firstSelectorGroup(groups: string[]): HTMLElement[] {
  for (const group of groups) {
    const found = Array.from(document.querySelectorAll<HTMLElement>(group));
    const filtered = dedupeOutermost(found);
    if (filtered.length) return filtered;
  }
  return [];
}

export function pickTitle(selectors: string[], generic: RegExp, fallback: string): string {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const t = textOf(el);
    if (t && !generic.test(t) && t.length < 200) return t;
  }
  const doc = document.title.replace(/\s*[-|–—].*$/, '').trim();
  if (doc && !generic.test(doc)) return doc;
  return fallback;
}

export function roleFromCommonAttrs(el: HTMLElement): MessageRole | null {
  const attrs = [
    el.getAttribute('data-message-author-role'),
    el.getAttribute('data-message-role'),
    el.getAttribute('data-role'),
    el.getAttribute('data-content'),
    el.getAttribute('data-author'),
  ];
  for (const a of attrs) {
    if (a === 'user' || a === 'human') return 'user';
    if (a === 'assistant' || a === 'bot' || a === 'model' || a === 'ai') return 'assistant';
  }

  const testId = (el.getAttribute('data-testid') || '').toLowerCase();
  if (/user/.test(testId) && !/assistant|bot|ai/.test(testId)) return 'user';
  if (/assistant|bot|ai-message|grok-response|model-response/.test(testId)) return 'assistant';

  const cls = (el.className?.toString?.() || '').toLowerCase();
  if (/\b(user-message|user-query|human|font-user|group\/user)\b/.test(cls)) return 'user';
  if (/\b(assistant|bot-message|model-response|font-claude|ai-message|group\/ai)\b/.test(cls)) {
    return 'assistant';
  }

  const tag = el.tagName.toLowerCase();
  if (tag === 'user-query') return 'user';
  if (tag === 'model-response' || tag === 'bot-response') return 'assistant';

  return null;
}

export function contentRoot(
  el: HTMLElement,
  selectors: string[],
): HTMLElement {
  for (const sel of selectors) {
    const c = el.querySelector(sel);
    if (c instanceof HTMLElement && textOf(c)) return c;
  }
  return el;
}

export function hashText(text: string): string {
  let h = 0;
  const s = text.slice(0, 64);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

export function stripCommonPrefixes(text: string): string {
  return text
    .replace(
      /^(你说：|You said:|ChatGPT\s*说：|ChatGPT said:|Gemini said:|Claude said:|Copilot said:|Grok said:)\s*/i,
      '',
    )
    .trim();
}

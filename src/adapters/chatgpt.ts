import type { ChatMessage, MessageRole, PlatformAdapter } from './types';
import { observeDomAndRoute } from './observe';

const TITLE_SELECTORS = [
  'nav a[href^="/c/"][aria-current="page"]',
  'nav a[data-active="true"]',
  'aside a[href^="/c/"][aria-current="page"]',
  '[data-testid="conversation-title"]',
  'main h1',
  'h1',
];

const GENERIC_TITLES = /^(chatgpt|new chat|untitled|chat|新聊天|我们先从哪里开始.*)?$/i;

/** Prefer newest → classic → search-unit layouts. */
const NODE_SELECTOR_GROUPS = [
  // Octane / logged-out & many 2026 threads: <li data-message-role>
  'li[data-message-role], [data-message-role="user"], [data-message-role="assistant"]',
  // Classic logged-in
  '[data-message-author-role]',
  // Signed-in search-unit layout (2026-09+)
  '[data-chatgpt-search-unit-key$=":user"], [data-chatgpt-search-unit-key$=":assistant"]',
  // Legacy turn wrappers
  '[data-testid^="conversation-turn"], article[data-testid*="conversation-turn"], .group\\/conversation-turn',
];

const USER_CONTENT_SELECTORS = [
  '[data-user-message-copy]',
  '[data-user-message-bubble]',
  '[data-message-content]',
  '.whitespace-pre-wrap',
  '.markdown',
  '[class*="markdown"]',
];

const ASSISTANT_CONTENT_SELECTORS = [
  '[data-assistant-markdown-root]',
  '[data-assistant-markdown]',
  '.markdown',
  '[class*="markdown"]',
  '.prose',
  '[data-message-content]',
  '.whitespace-pre-wrap',
];

function textOf(el: Element | null | undefined): string {
  return (el?.textContent || '').replace(/\u00a0/g, ' ').trim();
}

function stripSpeechPrefix(text: string): string {
  return text
    .replace(/^(你说：|You said:|ChatGPT\s*说：|ChatGPT said:)\s*/i, '')
    .trim();
}

function isJunkAssistant(el: HTMLElement, text: string): boolean {
  if (el.hasAttribute('data-conversation-recovery')) return true;
  if (el.querySelector('[data-conversation-recovery-status]')) return true;
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') {
    if (!text) return true;
  }
  if (/optimistic message/i.test(text)) return true;
  if (/^无法建立连接/.test(text)) return true;
  if (/^Unable to (load|connect)/i.test(text)) return true;
  // Empty pending streaming shell
  if (!text && el.id?.startsWith('pending-')) return true;
  return false;
}

function pickTitle(): string {
  for (const sel of TITLE_SELECTORS) {
    const el = document.querySelector(sel);
    const t = textOf(el);
    if (t && !GENERIC_TITLES.test(t) && t.length < 200) return t;
  }
  const docTitle = document.title
    .replace(/\s*[-|–—]\s*ChatGPT.*$/i, '')
    .replace(/^ChatGPT\s*[:：].*$/i, '')
    .trim();
  if (docTitle && !GENERIC_TITLES.test(docTitle) && !/^ChatGPT$/i.test(docTitle)) {
    return docTitle;
  }
  return 'ChatGPT Conversation';
}

function roleFrom(el: HTMLElement): MessageRole | null {
  const direct =
    el.getAttribute('data-message-role') ||
    el.getAttribute('data-message-author-role') ||
    el.getAttribute('data-role');
  if (direct === 'user' || direct === 'assistant') return direct;

  const unitKey = el.getAttribute('data-chatgpt-search-unit-key') || '';
  const unitMatch = unitKey.match(/:(user|assistant)$/);
  if (unitMatch) return unitMatch[1] as MessageRole;

  const nested =
    el.querySelector('[data-message-role], [data-message-author-role]')?.getAttribute(
      'data-message-role',
    ) ||
    el
      .querySelector('[data-message-author-role]')
      ?.getAttribute('data-message-author-role');
  if (nested === 'user' || nested === 'assistant') return nested;

  // Attribution heading fallback
  const attr = el.querySelector('[data-message-attribution], h4[aria-label]');
  const label = attr?.getAttribute('aria-label') || '';
  if (/你说|You said/i.test(label)) return 'user';
  if (/ChatGPT\s*说|ChatGPT said/i.test(label)) return 'assistant';

  if (el.querySelector('[data-user-message-bubble], [data-user-message-copy]')) return 'user';
  if (el.querySelector('[data-assistant-markdown], [data-assistant-markdown-root]')) {
    return 'assistant';
  }

  const testId = el.getAttribute('data-testid') || '';
  if (/user/i.test(testId)) return 'user';
  if (/assistant|agent/i.test(testId)) return 'assistant';

  return null;
}

function contentRoot(el: HTMLElement, role: MessageRole): HTMLElement {
  const selectors = role === 'user' ? USER_CONTENT_SELECTORS : ASSISTANT_CONTENT_SELECTORS;
  for (const sel of selectors) {
    const c = el.querySelector(sel);
    if (c instanceof HTMLElement && textOf(c)) return c;
  }
  // Prefer inner bubble over whole <li> (avoids action chrome)
  const bubble =
    el.querySelector<HTMLElement>('[data-user-message-bubble]') ||
    el.querySelector<HTMLElement>('[data-assistant-markdown-root]');
  if (bubble) return bubble;
  return el;
}

function collectRoleNodes(): HTMLElement[] {
  for (const group of NODE_SELECTOR_GROUPS) {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(group));
    // Filter nested duplicates: keep outermost among matches
    const filtered = nodes.filter((el) => {
      return !nodes.some((other) => other !== el && other.contains(el));
    });
    if (filtered.length) return filtered;
  }
  return [];
}

function messageId(el: HTMLElement, role: MessageRole, index: number, text: string): string {
  return (
    el.getAttribute('data-message-id') ||
    el.id ||
    el.getAttribute('data-chatgpt-search-unit-key') ||
    `chatgpt-${role}-${index}-${hashText(text)}`
  );
}

function hashText(text: string): string {
  let h = 0;
  const s = text.slice(0, 64);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

export const chatgptAdapter: PlatformAdapter = {
  id: 'chatgpt',
  displayName: 'ChatGPT',

  matches() {
    return location.hostname === 'chatgpt.com' || location.hostname.endsWith('.chatgpt.com');
  },

  getTitle() {
    return pickTitle();
  },

  extractMessages(): ChatMessage[] {
    const nodes = collectRoleNodes();
    const messages: ChatMessage[] = [];
    const seen = new Set<string>();

    nodes.forEach((el, index) => {
      const role = roleFrom(el);
      if (!role) return;

      const root = contentRoot(el, role);
      let text = stripSpeechPrefix(textOf(root));
      if (!text) text = stripSpeechPrefix(textOf(el));

      if (role === 'assistant' && isJunkAssistant(el, text)) return;
      if (!text) return;

      const id = messageId(el, role, index, text);
      if (seen.has(id)) return;
      seen.add(id);

      messages.push({
        id,
        role,
        text,
        html: root.innerHTML,
        element: el,
      });
    });

    return messages;
  },

  observe(onUpdate) {
    return observeDomAndRoute(onUpdate);
  },
};

import type { ChatMessage, MessageRole, PlatformAdapter } from './types';
import { observeDomAndRoute } from './observe';

const TITLE_SELECTORS = [
  '[data-testid="chat-title"]',
  'header h1',
  'main h1',
  '[class*="ConversationHeader"]',
  'title',
];

function textOf(el: Element | null | undefined): string {
  return (el?.textContent || '').replace(/\u00a0/g, ' ').trim();
}

function pickTitle(): string {
  for (const sel of TITLE_SELECTORS) {
    const el = document.querySelector(sel);
    const t = textOf(el);
    if (t && !/^claude$/i.test(t) && t.length < 200) return t;
  }
  const docTitle = document.title.replace(/\s*[-|–—]\s*Claude.*$/i, '').trim();
  return docTitle || 'Claude Conversation';
}

function roleFrom(el: HTMLElement): MessageRole | null {
  if (el.getAttribute('data-testid') === 'user-message') return 'user';
  if (el.getAttribute('data-testid') === 'assistant-message') return 'assistant';
  const dataRole = el.getAttribute('data-role') || el.getAttribute('data-message-role');
  if (dataRole === 'user' || dataRole === 'assistant') return dataRole;

  if (el.querySelector('[data-testid="user-message"]')) return 'user';
  if (el.querySelector('[data-testid="assistant-message"], .font-claude-message')) {
    return 'assistant';
  }

  const cls = el.className?.toString?.() || '';
  if (/human|user-message|font-user-message/i.test(cls)) return 'user';
  if (/assistant|claude-message|font-claude/i.test(cls)) return 'assistant';
  return null;
}

function contentRoot(el: HTMLElement): HTMLElement {
  const candidates = [
    el.querySelector('[data-testid="user-message"]'),
    el.querySelector('[data-testid="assistant-message"]'),
    el.querySelector('.font-claude-message'),
    el.querySelector('.prose'),
    el.querySelector('[class*="Markdown"]'),
    el.querySelector('[class*="markdown"]'),
  ];
  for (const c of candidates) {
    if (c instanceof HTMLElement && textOf(c)) return c;
  }
  return el;
}

function collectTurnNodes(): HTMLElement[] {
  const preferential = [
    '[data-testid="user-message"]',
    '[data-testid="assistant-message"]',
    '[data-testid="message"]',
    '[data-message-role="user"], [data-message-role="assistant"]',
    'div[data-role="user"], div[data-role="assistant"]',
  ];

  for (const sel of preferential) {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(sel));
    if (nodes.length) {
      return nodes.filter((el) => !nodes.some((o) => o !== el && o.contains(el)));
    }
  }

  const main = document.querySelector('main') || document.body;
  return Array.from(
    main.querySelectorAll<HTMLElement>(
      'div[class*="font-user-message"], div[class*="font-claude-message"], div.group\\/message',
    ),
  );
}

export const claudeAdapter: PlatformAdapter = {
  id: 'claude',
  displayName: 'Claude',

  matches() {
    return location.hostname === 'claude.ai' || location.hostname.endsWith('.claude.ai');
  },

  getTitle() {
    return pickTitle();
  },

  extractMessages(): ChatMessage[] {
    const nodes = collectTurnNodes();
    const messages: ChatMessage[] = [];
    const seen = new Set<string>();

    nodes.forEach((el, index) => {
      let role = roleFrom(el);
      if (!role) {
        const parent = el.closest<HTMLElement>('[data-testid], [data-role], [data-message-role]');
        if (parent) role = roleFrom(parent);
      }
      if (!role) return;

      const root = contentRoot(el);
      const text = textOf(root);
      if (!text) return;

      const id =
        el.getAttribute('data-message-id') ||
        el.id ||
        `claude-${role}-${index}-${text.slice(0, 24)}`;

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

    const deduped: ChatMessage[] = [];
    for (const m of messages) {
      const prev = deduped[deduped.length - 1];
      if (prev && prev.role === m.role && prev.text === m.text) continue;
      deduped.push(m);
    }
    return deduped;
  },

  observe(onUpdate) {
    return observeDomAndRoute(onUpdate);
  },
};

import type { ChatMessage, MessageRole, PlatformAdapter, PlatformId } from './types';
import {
  contentRoot,
  firstSelectorGroup,
  hashText,
  hostMatches,
  pickTitle,
  roleFromCommonAttrs,
  stripCommonPrefixes,
  textOf,
} from './dom';
import { observeDomAndRoute } from './observe';

export interface AdapterBlueprint {
  id: PlatformId;
  displayName: string;
  hosts: string[];
  /** Extra match beyond hostname (e.g. path gate for x.com/i/grok). */
  matchExtra?: () => boolean;
  titleSelectors: string[];
  genericTitle?: RegExp;
  nodeSelectorGroups: string[];
  userContentSelectors?: string[];
  assistantContentSelectors?: string[];
  roleFrom?: (el: HTMLElement) => MessageRole | null;
  isJunk?: (el: HTMLElement, role: MessageRole, text: string) => boolean;
}

const DEFAULT_USER_CONTENT = [
  '.query-text',
  '[data-message-content]',
  '.whitespace-pre-wrap',
  '.markdown',
  '[class*="markdown"]',
  '.prose',
  'p',
];

const DEFAULT_ASSISTANT_CONTENT = [
  '.model-response-text',
  '.response-content-markdown',
  '.ds-markdown',
  '[data-testid="markdown-reply"]',
  '.markdown',
  '[class*="markdown"]',
  '.prose',
  '[data-message-content]',
];

export function createAdapter(bp: AdapterBlueprint): PlatformAdapter {
  const generic = bp.genericTitle ?? /^(new chat|untitled|chat|新对话|新聊天|首页)?$/i;
  const userSel = bp.userContentSelectors ?? DEFAULT_USER_CONTENT;
  const asstSel = bp.assistantContentSelectors ?? DEFAULT_ASSISTANT_CONTENT;

  return {
    id: bp.id,
    displayName: bp.displayName,

    matches() {
      if (!hostMatches(bp.hosts)) return false;
      return bp.matchExtra ? bp.matchExtra() : true;
    },

    getTitle() {
      return pickTitle(bp.titleSelectors, generic, `${bp.displayName} Conversation`);
    },

    extractMessages(): ChatMessage[] {
      const nodes = firstSelectorGroup(bp.nodeSelectorGroups);
      const messages: ChatMessage[] = [];
      const seen = new Set<string>();

      nodes.forEach((el, index) => {
        const role = (bp.roleFrom?.(el) ?? roleFromCommonAttrs(el));
        if (!role) return;

        const root = contentRoot(el, role === 'user' ? userSel : asstSel);
        let text = stripCommonPrefixes(textOf(root));
        if (!text) text = stripCommonPrefixes(textOf(el));
        if (!text) return;
        if (bp.isJunk?.(el, role, text)) return;

        const id =
          el.getAttribute('data-message-id') ||
          el.id ||
          el.getAttribute('data-testid') ||
          `${bp.id}-${role}-${index}-${hashText(text)}`;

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

      // Collapse consecutive identical role+text (nested wrappers)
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
}

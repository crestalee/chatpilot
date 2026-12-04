import { createAdapter } from './create-adapter';
import { roleFromCommonAttrs, textOf } from './dom';
import type { MessageRole, PlatformAdapter } from './types';

/** International + domestic mainstream chat UIs (config-driven). */

export const geminiAdapter = createAdapter({
  id: 'gemini',
  displayName: 'Gemini',
  hosts: ['gemini.google.com'],
  titleSelectors: [
    '[data-test-id="conversation-title"]',
    '.conversation-title',
    'main h1',
    'h1',
  ],
  genericTitle: /^(gemini|google gemini|new chat|untitled)?$/i,
  nodeSelectorGroups: [
    'user-query, model-response',
    '[data-message-author="user"], [data-message-author="model"]',
    '.user-query, .model-response, .query-text, .model-response-text',
    '[class*="user-query"], [class*="model-response"]',
  ],
  userContentSelectors: ['.query-text', '.user-query-bubble-with-background', 'p'],
  assistantContentSelectors: [
    '.model-response-text',
    'message-content',
    '.markdown',
    '[class*="markdown"]',
  ],
  roleFrom(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'user-query') return 'user';
    if (tag === 'model-response') return 'assistant';
    if (el.getAttribute('data-message-author') === 'user') return 'user';
    if (el.getAttribute('data-message-author') === 'model') return 'assistant';
    return roleFromCommonAttrs(el);
  },
  isJunk(el, role, text) {
    if (role !== 'assistant') return false;
    if (el.closest('model-thoughts, [data-test-id="thinking-content"]')) return true;
    return /^(thinking|正在思考)/i.test(text);
  },
});

export const perplexityAdapter = createAdapter({
  id: 'perplexity',
  displayName: 'Perplexity',
  hosts: ['perplexity.ai'],
  titleSelectors: ['h1', '[class*="ThreadTitle"]', 'title'],
  genericTitle: /^(perplexity|home|new thread|ask anything)?$/i,
  nodeSelectorGroups: [
    '[data-testid="user-message"], [data-testid="answer-content"]',
    'div[data-workflow-entry], div[data-workflow-final-text]',
    '[class*="Query"], [class*="Answer"]',
    'main .prose, main [data-renderer="lm"]',
  ],
  userContentSelectors: [
    '[data-testid="user-message"]',
    '.whitespace-pre-wrap',
    'div[class*="Query"]',
  ],
  assistantContentSelectors: [
    '[data-testid="answer-content"]',
    'div[data-renderer="lm"]',
    '.prose',
    '[class*="markdown"]',
  ],
  roleFrom(el) {
    const testId = el.getAttribute('data-testid') || '';
    if (testId === 'user-message' || /query/i.test(testId)) return 'user';
    if (testId === 'answer-content' || el.hasAttribute('data-workflow-final-text')) {
      return 'assistant';
    }
    if (el.querySelector('[data-renderer="lm"]')) return 'assistant';
    return roleFromCommonAttrs(el);
  },
  isJunk(el) {
    return !!el.closest('[data-workflow-thought], [data-testid="thinking"]');
  },
});

export const copilotAdapter = createAdapter({
  id: 'copilot',
  displayName: 'Microsoft Copilot',
  hosts: ['copilot.microsoft.com', 'copilot.com', 'copilot.cloud.microsoft'],
  titleSelectors: ['h1', '[data-testid="chat-title"]', 'title'],
  genericTitle: /^(copilot|microsoft copilot|new chat|untitled)?$/i,
  nodeSelectorGroups: [
    '[data-content="user"], [data-content="assistant"]',
    '.group\\/user-message, .group\\/ai-message',
    '[data-testid="copilot-message-div"]',
    '[data-content="user-message"], [data-testid="response-message"]',
    '.user-turn, .bot-turn',
  ],
  userContentSelectors: [
    '[data-content="user-message"]',
    '[data-content="user"]',
    '.whitespace-pre-wrap',
  ],
  assistantContentSelectors: [
    '[data-testid="markdown-reply"]',
    '.ac-textBlock',
    '.group\\/ai-message-item',
    '.markdown',
    '[class*="markdown"]',
  ],
  roleFrom(el) {
    if (el.matches('.group\\/user-message') || el.getAttribute('data-content') === 'user') {
      return 'user';
    }
    if (
      el.matches('.group\\/ai-message') ||
      el.getAttribute('data-content') === 'assistant' ||
      el.getAttribute('data-testid') === 'copilot-message-div'
    ) {
      return 'assistant';
    }
    return roleFromCommonAttrs(el);
  },
  isJunk(el, role, text) {
    if (el.closest('.fai-Suggestion')) return true;
    if (/^Copilot said:/i.test(text) && text.length < 20) return true;
    return role === 'assistant' && !text;
  },
});

export const grokAdapter = createAdapter({
  id: 'grok',
  displayName: 'Grok',
  hosts: ['grok.com', 'grok.x.com', 'x.com'],
  matchExtra() {
    const h = location.hostname.replace(/^www\./, '');
    if (h === 'grok.com' || h === 'grok.x.com' || h.endsWith('.grok.com')) return true;
    // Only Grok surface on X — avoid polluting the main Twitter feed
    return h === 'x.com' && /\/i\/grok/i.test(location.pathname);
  },
  titleSelectors: ['h1', '[data-testid="conversation-title"]', 'title'],
  genericTitle: /^(grok|xai|new chat)?$/i,
  nodeSelectorGroups: [
    '[data-testid="user-message"], [data-testid="assistant-message"], [data-testid="grok-response"]',
    'div[id^="response-"]',
    '[data-message-author-role]',
    '.response-content-markdown',
  ],
  userContentSelectors: ['.whitespace-pre-wrap', '[class*="message"]', 'p'],
  assistantContentSelectors: [
    '.response-content-markdown',
    '[data-testid="assistant-message"]',
    '.markdown',
    '[class*="markdown"]',
  ],
  roleFrom(el) {
    const testId = el.getAttribute('data-testid') || '';
    if (testId === 'user-message') return 'user';
    if (testId === 'assistant-message' || testId === 'grok-response') return 'assistant';
    if (el.id?.startsWith('response-')) return 'assistant';
    if (el.classList.contains('items-end') || /\bitems-end\b/.test(el.className?.toString?.() || '')) {
      // layout heuristic used by some Grok builds
      if (el.querySelector('.response-content-markdown')) return 'assistant';
    }
    return roleFromCommonAttrs(el);
  },
});

export const poeAdapter = createAdapter({
  id: 'poe',
  displayName: 'Poe',
  hosts: ['poe.com'],
  titleSelectors: ['[class*="ChatHeader"]', 'h1', 'title'],
  genericTitle: /^(poe|new chat)?$/i,
  nodeSelectorGroups: [
    '[class*="Message_row"], [class*="ChatMessage"]',
    '[data-message-author-role]',
    '[class*="messageBubble"]',
  ],
  userContentSelectors: [
    '[class*="Message_human"], [class*="humanMessage"], [class*="UserMessage"]',
    '.markdown',
    'p',
  ],
  assistantContentSelectors: [
    '[class*="Markdown"], [class*="botMessage"], [class*="BotMessage"]',
    '.markdown',
    '[class*="markdown"]',
  ],
  roleFrom(el) {
    const cls = el.className?.toString?.() || '';
    if (/human|UserMessage|Message_human/i.test(cls)) return 'user';
    if (/bot|BotMessage|Message_bot|assistant/i.test(cls)) return 'assistant';
    return roleFromCommonAttrs(el);
  },
});

export const mistralAdapter = createAdapter({
  id: 'mistral',
  displayName: 'Mistral',
  hosts: ['chat.mistral.ai'],
  titleSelectors: ['h1', '[class*="ConversationTitle"]', 'title'],
  genericTitle: /^(mistral|le chat|new chat)?$/i,
  nodeSelectorGroups: [
    '[data-message-author-role]',
    '[data-role="user"], [data-role="assistant"]',
    '.user-message, .assistant-message',
  ],
});

export const deepseekAdapter = createAdapter({
  id: 'deepseek',
  displayName: 'DeepSeek',
  hosts: ['chat.deepseek.com'],
  titleSelectors: ['[class*="chat-title"]', 'h1', 'title'],
  genericTitle: /^(deepseek|新对话|new chat)?$/i,
  nodeSelectorGroups: [
    '[data-message-author-role]',
    '[data-testid="user-message"], [class*="UserMessage"], [class*="AssistantMessage"]',
    '.ds-message, .ds-markdown',
  ],
  userContentSelectors: ['.f-markdown', '.whitespace-pre-wrap', 'p'],
  assistantContentSelectors: ['.ds-markdown', '.f-markdown', '[class*="markdown"]'],
  isJunk(el, role) {
    if (role !== 'assistant') return false;
    return !!el.closest('.ds-think-content, [class*="think-content"]');
  },
});

export const kimiAdapter = createAdapter({
  id: 'kimi',
  displayName: 'Kimi',
  hosts: ['kimi.moonshot.cn', 'kimi.com'],
  titleSelectors: ['[class*="conversation-title"]', 'h1', 'title'],
  genericTitle: /^(kimi|月之暗面|新会话|new chat)?$/i,
  nodeSelectorGroups: [
    '[data-testid="message"], [data-testid="chat-message"]',
    '[data-message-role], [data-role]',
    '[class*="chat-content-item"], [class*="message-item"], [class*="MessageItem"]',
    '[class*="segment-container"]',
  ],
  userContentSelectors: [
    '[class*="user-content"]',
    '.markdown',
    '[class*="markdown"]',
    '.chat-content-item-user',
  ],
  assistantContentSelectors: [
    '[class*="markdown"]',
    '.markdown',
    '[class*="assistant-content"]',
    '.chat-content-item-assistant',
  ],
  roleFrom(el) {
    const r = roleFromCommonAttrs(el);
    if (r) return r;
    const cls = el.className?.toString?.() || '';
    if (/user/i.test(cls) && !/assistant/i.test(cls)) return 'user';
    if (/assistant|bot|kimi/i.test(cls)) return 'assistant';
    return null;
  },
});

export const doubaoAdapter = createAdapter({
  id: 'doubao',
  displayName: '豆包',
  hosts: ['doubao.com'],
  titleSelectors: ['[data-testid="conversation-title"]', 'h1', 'title'],
  genericTitle: /^(豆包|doubao|新对话|new chat)?$/i,
  nodeSelectorGroups: [
    '[data-testid="message_text_content"], [data-testid="message-block"]',
    '[data-testid*="message"]',
    '[class*="message-block"], [class*="Message"]',
    '[data-message-role], [data-role]',
  ],
  userContentSelectors: [
    '[data-testid="message_text_content"]',
    '[class*="user"]',
    '.whitespace-pre-wrap',
  ],
  assistantContentSelectors: [
    '[data-testid="message_text_content"]',
    '[class*="markdown"]',
    '.markdown',
  ],
  roleFrom(el): MessageRole | null {
    const r = roleFromCommonAttrs(el);
    if (r) return r;
    // Doubao often nests role on ancestors
    const row = el.closest<HTMLElement>(
      '[data-testid*="user"], [data-testid*="bot"], [data-testid*="assistant"], [class*="user"], [class*="bot"]',
    );
    if (row) {
      const id = `${row.getAttribute('data-testid') || ''} ${row.className}`;
      if (/user/i.test(id) && !/assistant|bot/i.test(id)) return 'user';
      if (/assistant|bot/i.test(id)) return 'assistant';
    }
    // Alternating layout fallback via avatar/label
    if (el.querySelector('[data-testid*="user_avatar"], [aria-label*="用户"]')) return 'user';
    if (el.querySelector('[data-testid*="bot_avatar"], [aria-label*="豆包"]')) return 'assistant';
    return null;
  },
});

export const tongyiAdapter = createAdapter({
  id: 'tongyi',
  displayName: '通义千问',
  hosts: [
    'tongyi.aliyun.com',
    'tongyi.com',
    'qianwen.aliyun.com',
    'qianwen.com',
    'www.tongyi.com',
    'www.qianwen.com',
  ],
  titleSelectors: ['[class*="chatTitle"]', 'h1', 'title'],
  genericTitle: /^(通义|通义千问|千问|tongyi|qianwen|新对话)?$/i,
  nodeSelectorGroups: [
    '[class*="questionItem"], [class*="answerItem"]',
    '[class*="chatMsg"], [class*="ChatItem"]',
    '[data-role="user"], [data-role="assistant"]',
    '[class*="userMsg"], [class*="botMsg"]',
  ],
  userContentSelectors: ['.tongyi-markdown', '[class*="question"]', 'p'],
  assistantContentSelectors: ['.tongyi-markdown', '[class*="markdown"]', '.markdown', 'p'],
  roleFrom(el) {
    const cls = el.className?.toString?.() || '';
    if (/question|userMsg|user/i.test(cls) && !/answer|bot/i.test(cls)) return 'user';
    if (/answer|botMsg|assistant|bot/i.test(cls)) return 'assistant';
    return roleFromCommonAttrs(el);
  },
});

export const chatglmAdapter = createAdapter({
  id: 'chatglm',
  displayName: '智谱清言',
  hosts: ['chatglm.cn', 'chat.zhipuai.cn'],
  titleSelectors: ['[class*="conversation-title"]', 'h1', 'title'],
  genericTitle: /^(清言|智谱|chatglm|zhipu|新对话)?$/i,
  nodeSelectorGroups: [
    '[data-testid="user-message"], [data-testid="assistant-message"]',
    '[class*="chat-message"], [class*="ChatMessage"]',
    '[data-role], [data-message-role]',
  ],
  assistantContentSelectors: ['.markdown-body', '.markdown', '[class*="markdown"]'],
});

export const yuanbaoAdapter = createAdapter({
  id: 'yuanbao',
  displayName: '腾讯元宝',
  hosts: ['yuanbao.tencent.com'],
  titleSelectors: ['[class*="conversation-title"]', 'h1', 'title'],
  genericTitle: /^(元宝|腾讯元宝|yuanbao|新对话)?$/i,
  nodeSelectorGroups: [
    '[class*="agent-chat__list__item"]',
    '[class*="chat-message"], [class*="MessageItem"]',
    '[data-role], [data-message-role]',
  ],
  userContentSelectors: ['[class*="hyc-content-text"]', '.markdown', 'p'],
  assistantContentSelectors: [
    '[class*="hyc-content-text"]',
    '[class*="markdown"]',
    '.markdown',
  ],
  roleFrom(el) {
    const cls = el.className?.toString?.() || '';
    if (/__human|user|question/i.test(cls)) return 'user';
    if (/__ai|assistant|bot|agent/i.test(cls)) return 'assistant';
    return roleFromCommonAttrs(el);
  },
});

export const wenxinAdapter = createAdapter({
  id: 'wenxin',
  displayName: '文心一言',
  hosts: ['yiyan.baidu.com', 'wenxin.baidu.com', 'chat.baidu.com'],
  titleSelectors: ['[class*="session-title"]', 'h1', 'title'],
  genericTitle: /^(文心一言|文心|yiyan|ernie|新对话)?$/i,
  nodeSelectorGroups: [
    '[class*="question-wrap"], [class*="answer-wrap"]',
    '[class*="chat-question"], [class*="chat-answer"]',
    '[data-role], [data-message-role]',
    '[class*="Message"]',
  ],
  userContentSelectors: ['[class*="question"]', '.custom-html', 'pre', 'p'],
  assistantContentSelectors: [
    '[class*="answer"]',
    '.custom-html',
    '[class*="markdown"]',
    'pre',
    'p',
  ],
  roleFrom(el) {
    const cls = el.className?.toString?.() || '';
    if (/question/i.test(cls) && !/answer/i.test(cls)) return 'user';
    if (/answer/i.test(cls)) return 'assistant';
    return roleFromCommonAttrs(el);
  },
  isJunk(_el, _role, text) {
    return !text || textOf(_el).length < 1;
  },
});

export const siteAdapters: PlatformAdapter[] = [
  geminiAdapter,
  perplexityAdapter,
  copilotAdapter,
  grokAdapter,
  poeAdapter,
  mistralAdapter,
  deepseekAdapter,
  kimiAdapter,
  doubaoAdapter,
  tongyiAdapter,
  chatglmAdapter,
  yuanbaoAdapter,
  wenxinAdapter,
];

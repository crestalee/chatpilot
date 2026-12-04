export type MessageRole = 'user' | 'assistant';

export type PlatformId =
  | 'chatgpt'
  | 'claude'
  | 'gemini'
  | 'perplexity'
  | 'copilot'
  | 'grok'
  | 'poe'
  | 'mistral'
  | 'deepseek'
  | 'kimi'
  | 'doubao'
  | 'tongyi'
  | 'chatglm'
  | 'yuanbao'
  | 'wenxin';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  html: string;
  element: HTMLElement;
}

export interface PlatformAdapter {
  readonly id: PlatformId;
  readonly displayName: string;
  matches(): boolean;
  getTitle(): string;
  extractMessages(): ChatMessage[];
  /** Observe DOM & SPA route changes; call onUpdate (debounced by caller). Returns cleanup. */
  observe(onUpdate: () => void): () => void;
}

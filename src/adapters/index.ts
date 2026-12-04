import { chatgptAdapter } from './chatgpt';
import { claudeAdapter } from './claude';
import { siteAdapters } from './sites';
import type { PlatformAdapter } from './types';

export type { ChatMessage, MessageRole, PlatformAdapter, PlatformId } from './types';

/** Order matters only for overlapping host claims (e.g. grok.com vs x.com). */
const adapters: PlatformAdapter[] = [chatgptAdapter, claudeAdapter, ...siteAdapters];

export function resolveAdapter(): PlatformAdapter | null {
  return adapters.find((a) => a.matches()) ?? null;
}

export function listAdapters(): PlatformAdapter[] {
  return adapters.slice();
}

import type { ChatMessage, PlatformAdapter } from '../adapters';

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function isScrollable(el: HTMLElement): boolean {
  const st = getComputedStyle(el);
  const oy = st.overflowY;
  if (!(oy === 'auto' || oy === 'scroll' || oy === 'overlay')) return false;
  return el.scrollHeight > el.clientHeight + 40;
}

/** Find the conversation thread scroller (virtualized lists live here). */
export function findConversationScroller(): HTMLElement {
  const seeds = [
    document.querySelector<HTMLElement>('[data-conversation-transcript]'),
    document.querySelector<HTMLElement>('[data-mobile-thread-content]'),
    document.querySelector<HTMLElement>('main'),
    document.querySelector<HTMLElement>('[role="main"]'),
    document.querySelector<HTMLElement>('#__next'),
    document.body,
  ].filter(Boolean) as HTMLElement[];

  for (const seed of seeds) {
    let cur: HTMLElement | null = seed;
    while (cur) {
      if (isScrollable(cur)) return cur;
      cur = cur.parentElement;
    }
  }

  // Fallback: largest scrollable descendant under main/body
  const root = document.querySelector('main') || document.body;
  let best: HTMLElement = document.scrollingElement as HTMLElement;
  let bestDelta = 0;
  root.querySelectorAll<HTMLElement>('*').forEach((el) => {
    if (!isScrollable(el)) return;
    const delta = el.scrollHeight - el.clientHeight;
    if (delta > bestDelta) {
      bestDelta = delta;
      best = el;
    }
  });
  return best || (document.scrollingElement as HTMLElement) || document.body;
}

function snapshot(msg: ChatMessage): ChatMessage {
  // Freeze text/html now — virtualized nodes get destroyed on scroll
  return {
    id: msg.id,
    role: msg.role,
    text: msg.text,
    html: msg.html,
    element: msg.element,
  };
}

function mergeInto(vault: Map<string, ChatMessage>, batch: ChatMessage[]) {
  for (const raw of batch) {
    const msg = snapshot(raw);
    const prev = vault.get(msg.id);
    if (!prev || msg.text.length >= prev.text.length) {
      vault.set(msg.id, msg);
    }
  }
}

/**
 * Scroll the thread top→bottom while collecting messages.
 * ChatGPT / Gemini etc. virtualize DOM; without this, only ~1 viewport (~10 turns) exists.
 */
export async function harvestAllMessages(
  adapter: PlatformAdapter,
  opts?: { onProgress?: (count: number) => void },
): Promise<ChatMessage[]> {
  const vault = new Map<string, ChatMessage>();
  mergeInto(vault, adapter.extractMessages());
  opts?.onProgress?.(vault.size);

  const scroller = findConversationScroller();
  const maxSteps = 80;
  let stableRounds = 0;
  let lastSize = vault.size;
  let lastScroll = -1;

  // Start from top so early turns mount
  try {
    scroller.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    scroller.scrollTop = 0;
  }
  await sleep(350);
  mergeInto(vault, adapter.extractMessages());
  opts?.onProgress?.(vault.size);

  for (let step = 0; step < maxSteps; step++) {
    const before = scroller.scrollTop;
    const stepPx = Math.max(Math.floor(scroller.clientHeight * 0.75), 400);
    const next = Math.min(before + stepPx, scroller.scrollHeight);
    try {
      scroller.scrollTo({ top: next, behavior: 'instant' as ScrollBehavior });
    } catch {
      scroller.scrollTop = next;
    }
    await sleep(220);
    mergeInto(vault, adapter.extractMessages());
    opts?.onProgress?.(vault.size);

    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8;
    const noScroll = Math.abs(scroller.scrollTop - lastScroll) < 2;
    const noGrowth = vault.size === lastSize;

    if (noGrowth) stableRounds += 1;
    else stableRounds = 0;

    lastSize = vault.size;
    lastScroll = scroller.scrollTop;

    if ((atBottom || noScroll) && stableRounds >= 3) break;
    if (before === scroller.scrollTop && atBottom) break;
  }

  // One more pass from bottom
  try {
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'instant' as ScrollBehavior });
  } catch {
    scroller.scrollTop = scroller.scrollHeight;
  }
  await sleep(300);
  mergeInto(vault, adapter.extractMessages());
  opts?.onProgress?.(vault.size);

  // Prefer document order for still-connected nodes; keep harvest order otherwise
  const list = [...vault.values()];
  list.sort((a, b) => {
    const aOk = a.element?.isConnected;
    const bOk = b.element?.isConnected;
    if (aOk && bOk) {
      const pos = a.element.compareDocumentPosition(b.element);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    }
    return 0;
  });

  return list;
}

/** Session vault: keep messages seen while user scrolls the page. */
export class MessageVault {
  private key = '';
  private map = new Map<string, ChatMessage>();

  resetIfNeeded() {
    const k = `${location.origin}${location.pathname}`;
    if (k !== this.key) {
      this.key = k;
      this.map.clear();
    }
  }

  ingest(messages: ChatMessage[]): ChatMessage[] {
    this.resetIfNeeded();
    mergeInto(this.map, messages);
    return [...this.map.values()];
  }

  clear() {
    this.map.clear();
  }
}

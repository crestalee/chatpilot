import type { ChatMessage, PlatformAdapter } from '../adapters';
import {
  buildMarkdownDocument,
  downloadTextFile,
  safeFilename,
} from '../utils/export-md';
import { openPrintView } from '../utils/export-pdf';
import { exportWordDoc } from '../utils/export-word';
import { harvestAllMessages } from '../utils/harvest';
import type { LicenseState } from '../utils/license';

export interface QaPair {
  id: string;
  user: ChatMessage;
  assistant?: ChatMessage;
}

export function pairMessages(messages: ChatMessage[]): QaPair[] {
  const pairs: QaPair[] = [];
  let pending: ChatMessage | null = null;

  for (const msg of messages) {
    if (msg.role === 'user') {
      if (pending) {
        pairs.push({ id: pending.id, user: pending });
      }
      pending = msg;
    } else if (msg.role === 'assistant') {
      if (pending) {
        pairs.push({ id: pending.id, user: pending, assistant: msg });
        pending = null;
      }
    }
  }
  if (pending) pairs.push({ id: pending.id, user: pending });
  return pairs;
}

function truncate(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1) + '…';
}

export class ExportPanel {
  private backdrop: HTMLElement;
  private listEl: HTMLElement;
  private hintEl: HTMLElement;
  private pairs: QaPair[] = [];
  private selected = new Set<string>();
  private adapter: PlatformAdapter | null = null;
  private license: LicenseState = { isPro: false, licenseKey: '' };
  private harvesting = false;

  constructor(private root: ShadowRoot) {
    this.backdrop = root.querySelector('#cp-export') as HTMLElement;
    this.listEl = root.querySelector('#cp-export-list') as HTMLElement;
    this.hintEl = root.querySelector('#cp-export-hint') as HTMLElement;

    root.querySelector('#cp-export-close')?.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    root.querySelector('#cp-export-select-all')?.addEventListener('click', () => {
      if (!this.license.isPro) return;
      this.pairs.forEach((p) => this.selected.add(p.id));
      this.renderList();
    });
    root.querySelector('#cp-export-clear')?.addEventListener('click', () => {
      if (!this.license.isPro) return;
      this.selected.clear();
      this.renderList();
    });

    root.querySelector('#cp-export-md')?.addEventListener('click', () => this.exportMarkdown());
    root.querySelector('#cp-export-pdf')?.addEventListener('click', () => this.exportPdf());
    root.querySelector('#cp-export-word')?.addEventListener('click', () => this.exportWord());
  }

  setLicense(state: LicenseState) {
    this.license = state;
    this.syncProUi();
  }

  open(adapter: PlatformAdapter, messages: ChatMessage[]) {
    this.adapter = adapter;
    this.pairs = pairMessages(messages);
    this.selected = new Set(this.pairs.map((p) => p.id));
    this.renderList();
    this.syncProUi();
    this.backdrop.classList.add('open');
    // Virtualized UIs only keep ~1 viewport in DOM — scroll-harvest the rest.
    void this.harvestAndRefresh();
  }

  close() {
    this.backdrop.classList.remove('open');
  }

  private async harvestAndRefresh() {
    if (!this.adapter || this.harvesting) return;
    this.harvesting = true;
    const prevHint = this.hintEl.innerHTML;
    this.hintEl.innerHTML = `<span class="cp-hint">正在滚动扫描全部对话…（虚拟列表不会一次挂载所有轮次）</span>`;

    try {
      const all = await harvestAllMessages(this.adapter, {
        onProgress: (count) => {
          this.hintEl.innerHTML = `<span class="cp-hint">扫描中… 已收集 ${count} 条消息</span>`;
        },
      });
      this.pairs = pairMessages(all);
      this.selected = new Set(this.pairs.map((p) => p.id));
      this.renderList();
      this.syncProUi();
      void prevHint;
      this.hintEl.innerHTML = this.license.isPro
        ? `<span class="cp-badge pro">PRO</span> 已扫描 ${this.pairs.length} 轮问答，可勾选导出`
        : `<span class="cp-lock">已扫描 ${this.pairs.length} 轮 · Free 可导出全部 Markdown</span>`;
    } catch {
      this.syncProUi();
    } finally {
      this.harvesting = false;
    }
  }

  private syncProUi() {
    const isPro = this.license.isPro;
    const selectAll = this.root.querySelector('#cp-export-select-all') as HTMLButtonElement | null;
    const clear = this.root.querySelector('#cp-export-clear') as HTMLButtonElement | null;
    const pdf = this.root.querySelector('#cp-export-pdf') as HTMLButtonElement | null;
    const word = this.root.querySelector('#cp-export-word') as HTMLButtonElement | null;

    [selectAll, clear, pdf, word].forEach((btn) => {
      if (!btn) return;
      btn.disabled = !isPro || this.harvesting;
      btn.title = isPro ? '' : 'Pro feature — unlock in extension popup';
    });

    const md = this.root.querySelector('#cp-export-md') as HTMLButtonElement | null;
    if (md) md.disabled = this.harvesting;

    if (this.harvesting) return;

    this.hintEl.innerHTML = isPro
      ? `<span class="cp-badge pro">PRO</span> 已解锁勾选导出 / Clean PDF / Word · 共 ${this.pairs.length} 轮`
      : `<span class="cp-lock">Free：可导出全部 Markdown（共 ${this.pairs.length} 轮）。Pro 密钥 DEV-PRO-2026</span>`;
  }

  private renderList() {
    if (!this.pairs.length) {
      this.listEl.innerHTML = `<div class="cp-empty">No Q&A pairs found in this conversation.</div>`;
      return;
    }

    this.listEl.innerHTML = this.pairs
      .map((p, i) => {
        const checked = this.selected.has(p.id) ? 'checked' : '';
        const disabled = this.license.isPro ? '' : 'disabled';
        const a = p.assistant ? truncate(p.assistant.text, 120) : '(no reply yet)';
        return `
          <label class="cp-pair">
            <input type="checkbox" data-id="${escapeAttr(p.id)}" ${checked} ${disabled} />
            <div>
              <div class="meta">#${i + 1}</div>
              <div class="q">${escapeHtml(truncate(p.user.text, 160))}</div>
              <div class="a">${escapeHtml(a)}</div>
            </div>
          </label>`;
      })
      .join('');

    this.listEl.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!this.license.isPro) {
          input.checked = true;
          return;
        }
        const id = input.dataset.id!;
        if (input.checked) this.selected.add(id);
        else this.selected.delete(id);
      });
    });
  }

  private messagesForExport(): ChatMessage[] {
    const useSelection = this.license.isPro;
    const chosen = useSelection
      ? this.pairs.filter((p) => this.selected.has(p.id))
      : this.pairs;

    const out: ChatMessage[] = [];
    for (const p of chosen) {
      out.push(p.user);
      if (p.assistant) out.push(p.assistant);
    }
    return out;
  }

  private exportMarkdown() {
    if (!this.adapter || this.harvesting) return;
    const msgs = this.messagesForExport();
    if (!msgs.length) return;
    const title = this.adapter.getTitle();
    const md = buildMarkdownDocument(title, msgs, this.adapter.displayName);
    downloadTextFile(`${safeFilename(title)}.md`, md, 'text/markdown;charset=utf-8');
  }

  private exportPdf() {
    if (!this.license.isPro || !this.adapter || this.harvesting) return;
    const msgs = this.messagesForExport();
    if (!msgs.length) return;
    openPrintView(this.adapter.getTitle(), msgs, this.adapter.displayName);
  }

  private exportWord() {
    if (!this.license.isPro || !this.adapter || this.harvesting) return;
    const msgs = this.messagesForExport();
    if (!msgs.length) return;
    exportWordDoc(this.adapter.getTitle(), msgs, this.adapter.displayName);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/'/g, '&#39;');
}

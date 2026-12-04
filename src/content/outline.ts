import type { ChatMessage, PlatformAdapter } from '../adapters';
import type { LicenseState } from '../utils/license';
import { ExportPanel } from './export-panel';
import { SHADOW_STYLES } from './styles';

function truncate(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1) + '…';
}

function prefersDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false;
}

export class OutlineUI {
  private host: HTMLElement;
  private shadow: ShadowRoot;
  private drawer!: HTMLElement;
  private capsule!: HTMLElement;
  private listEl!: HTMLElement;
  private countEl!: HTMLElement;
  private searchInput!: HTMLInputElement;
  private badgeEl!: HTMLElement;
  private exportPanel!: ExportPanel;
  private open = false;
  private filter = '';
  private messages: ChatMessage[] = [];
  private adapter: PlatformAdapter | null = null;
  private license: LicenseState = { isPro: false, licenseKey: '' };

  constructor() {
    this.host = document.createElement('div');
    this.host.id = 'chatpilot-root';
    this.host.setAttribute('data-chatpilot', '1');
    this.shadow = this.host.attachShadow({ mode: 'open' });
    this.shadow.innerHTML = this.template();
    document.documentElement.appendChild(this.host);

    this.cacheEls();
    this.bind();
    this.applyThemeClass();
    window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener('change', () => {
      this.applyThemeClass();
    });
  }

  private template(): string {
    return `
      <style>${SHADOW_STYLES}</style>
      <div class="cp-root" id="cp-root">
        <div class="cp-rail">
          <div class="cp-drawer" id="cp-drawer">
            <div class="cp-head">
              <h1>Outline</h1>
              <button class="cp-btn primary" id="cp-export-btn" type="button">Export</button>
              <button class="cp-btn ghost" id="cp-collapse" type="button" aria-label="Collapse">✕</button>
            </div>
            <div class="cp-search">
              <input id="cp-search" type="search" placeholder="Filter questions…" autocomplete="off" />
            </div>
            <div class="cp-list" id="cp-list"></div>
            <div class="cp-foot">
              <span id="cp-platform">—</span>
              <span class="cp-badge" id="cp-badge">FREE</span>
            </div>
          </div>
          <button class="cp-capsule" id="cp-capsule" type="button" title="ChatPilot Outline">
            <span class="dot"></span>
            <span class="label">Outline</span>
            <span class="count" id="cp-count">0</span>
          </button>
        </div>

        <div class="cp-modal-backdrop" id="cp-export">
          <div class="cp-modal" role="dialog" aria-modal="true" aria-label="Export conversation">
            <div class="cp-modal-head">
              <h2>Clean Export</h2>
              <button class="cp-btn ghost" id="cp-export-close" type="button">Close</button>
            </div>
            <div class="cp-modal-tools">
              <button class="cp-btn" id="cp-export-select-all" type="button">Select all</button>
              <button class="cp-btn" id="cp-export-clear" type="button">Clear</button>
              <span class="cp-hint" id="cp-export-hint"></span>
            </div>
            <div class="cp-modal-body" id="cp-export-list"></div>
            <div class="cp-modal-foot">
              <button class="cp-btn primary" id="cp-export-md" type="button">Export Markdown</button>
              <button class="cp-btn" id="cp-export-pdf" type="button">Clean PDF</button>
              <button class="cp-btn" id="cp-export-word" type="button">Word (.doc)</button>
              <span class="spacer"></span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private cacheEls() {
    this.drawer = this.shadow.querySelector('#cp-drawer') as HTMLElement;
    this.capsule = this.shadow.querySelector('#cp-capsule') as HTMLElement;
    this.listEl = this.shadow.querySelector('#cp-list') as HTMLElement;
    this.countEl = this.shadow.querySelector('#cp-count') as HTMLElement;
    this.searchInput = this.shadow.querySelector('#cp-search') as HTMLInputElement;
    this.badgeEl = this.shadow.querySelector('#cp-badge') as HTMLElement;
    this.exportPanel = new ExportPanel(this.shadow);
  }

  private bind() {
    this.capsule.addEventListener('click', () => this.setOpen(!this.open));
    this.shadow.querySelector('#cp-collapse')?.addEventListener('click', () => this.setOpen(false));
    this.searchInput.addEventListener('input', () => {
      this.filter = this.searchInput.value.trim().toLowerCase();
      this.renderList();
    });
    this.shadow.querySelector('#cp-export-btn')?.addEventListener('click', () => {
      if (!this.adapter) return;
      this.exportPanel.open(this.adapter, this.messages);
    });
  }

  private applyThemeClass() {
    const root = this.shadow.querySelector('#cp-root');
    root?.classList.toggle('cp-dark', prefersDark());
  }

  setLicense(state: LicenseState) {
    this.license = state;
    this.badgeEl.textContent = state.isPro ? 'PRO' : 'FREE';
    this.badgeEl.classList.toggle('pro', state.isPro);
    this.exportPanel.setLicense(state);
  }

  setOpen(next: boolean) {
    this.open = next;
    this.drawer.classList.toggle('open', next);
    this.capsule.style.display = next ? 'none' : 'flex';
  }

  update(adapter: PlatformAdapter, messages: ChatMessage[]) {
    this.adapter = adapter;
    this.messages = messages;
    const platform = this.shadow.querySelector('#cp-platform');
    if (platform) platform.textContent = adapter.displayName;
    this.renderList();
  }

  private userQuestions(): { index: number; msg: ChatMessage }[] {
    const users = this.messages.filter((m) => m.role === 'user');
    return users.map((msg, index) => ({ index, msg }));
  }

  private renderList() {
    const items = this.userQuestions().filter(({ msg }) =>
      this.filter ? msg.text.toLowerCase().includes(this.filter) : true,
    );

    this.countEl.textContent = String(this.userQuestions().length);

    if (!items.length) {
      this.listEl.innerHTML = `<div class="cp-empty">${
        this.filter ? 'No matching questions.' : 'No questions yet — start chatting.'
      }</div>`;
      return;
    }

    this.listEl.innerHTML = items
      .map(
        ({ index, msg }) => `
        <button class="cp-item" type="button" data-id="${cssEscape(msg.id)}">
          <span class="idx">${index + 1}</span>
          <span class="txt">${escapeHtml(truncate(msg.text, 35))}</span>
        </button>`,
      )
      .join('');

    this.listEl.querySelectorAll<HTMLButtonElement>('.cp-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const target = this.messages.find((m) => m.id === id);
        if (target) this.scrollToMessage(target);
      });
    });
  }

  private scrollToMessage(msg: ChatMessage) {
    const el = msg.element;
    if (!el?.isConnected) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const prev = el.style.outline;
    const prevBg = el.style.backgroundColor;
    const prevTransition = el.style.transition;
    el.style.transition = 'background-color .2s ease, outline .2s ease';
    el.style.outline = '2px solid #2dd4bf';
    el.style.backgroundColor = 'rgba(45, 212, 191, 0.15)';
    window.setTimeout(() => {
      el.style.outline = prev;
      el.style.backgroundColor = prevBg;
      el.style.transition = prevTransition;
    }, 1400);
  }

  destroy() {
    this.host.remove();
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cssEscape(s: string): string {
  // dataset round-trip; escape quotes for attribute
  return s.replace(/"/g, '&quot;');
}

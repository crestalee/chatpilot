/** All UI styles live inside Shadow DOM — never touch host page CSS. */
export const SHADOW_STYLES = /* css */ `
:host, * { box-sizing: border-box; }

:host {
  all: initial;
  font-family: "IBM Plex Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
}

:root, .cp-root {
  --cp-bg: #ffffff;
  --cp-bg-soft: #f4f5f7;
  --cp-fg: #1a1d23;
  --cp-muted: #6b7280;
  --cp-border: rgba(0,0,0,.1);
  --cp-accent: #0f766e;
  --cp-accent-fg: #ffffff;
  --cp-danger: #b91c1c;
  --cp-shadow: 0 12px 40px rgba(15, 23, 42, .16);
  --cp-highlight: rgba(15, 118, 110, .18);
}

@media (prefers-color-scheme: dark) {
  .cp-root {
    --cp-bg: #16181d;
    --cp-bg-soft: #1e222a;
    --cp-fg: #e8eaed;
    --cp-muted: #9aa0a6;
    --cp-border: rgba(255,255,255,.12);
    --cp-accent: #2dd4bf;
    --cp-accent-fg: #042f2e;
    --cp-shadow: 0 12px 40px rgba(0,0,0,.45);
    --cp-highlight: rgba(45, 212, 191, .22);
  }
}

.cp-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483646;
  color: var(--cp-fg);
}

.cp-rail {
  pointer-events: auto;
  position: fixed;
  top: 50%;
  right: 12px;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.cp-capsule {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px 8px 12px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--cp-bg) 92%, transparent);
  border: 1px solid var(--cp-border);
  box-shadow: var(--cp-shadow);
  backdrop-filter: blur(10px);
  cursor: pointer;
  user-select: none;
  transition: transform .18s ease, opacity .18s ease;
}
.cp-capsule:hover { transform: translateX(-2px); }
.cp-capsule .dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: var(--cp-accent);
}
.cp-capsule .label {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: .02em;
}
.cp-capsule .count {
  font-size: 11px;
  color: var(--cp-muted);
  min-width: 1.5em;
  text-align: center;
}

.cp-drawer {
  width: min(320px, calc(100vw - 24px));
  max-height: min(72vh, 640px);
  display: none;
  flex-direction: column;
  background: var(--cp-bg);
  border: 1px solid var(--cp-border);
  border-radius: 16px;
  box-shadow: var(--cp-shadow);
  overflow: hidden;
}
.cp-drawer.open { display: flex; }

.cp-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--cp-border);
  background: var(--cp-bg-soft);
}
.cp-head h1 {
  margin: 0;
  flex: 1;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: .01em;
}
.cp-btn {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-bg);
  color: var(--cp-fg);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  line-height: 1;
}
.cp-btn:hover { border-color: var(--cp-accent); }
.cp-btn.primary {
  background: var(--cp-accent);
  color: var(--cp-accent-fg);
  border-color: transparent;
}
.cp-btn.ghost { background: transparent; }
.cp-btn:disabled {
  opacity: .45;
  cursor: not-allowed;
}

.cp-search {
  padding: 10px 12px 0;
}
.cp-search input {
  width: 100%;
  border: 1px solid var(--cp-border);
  background: var(--cp-bg-soft);
  color: var(--cp-fg);
  border-radius: 10px;
  padding: 8px 10px;
  font-size: 12px;
  outline: none;
}
.cp-search input:focus { border-color: var(--cp-accent); }

.cp-list {
  flex: 1;
  overflow: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cp-item {
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: 8px;
  align-items: start;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  cursor: pointer;
  text-align: left;
  background: transparent;
  color: inherit;
  font: inherit;
}
.cp-item:hover, .cp-item:focus-visible {
  background: var(--cp-bg-soft);
  border-color: var(--cp-border);
  outline: none;
}
.cp-item .idx {
  font-size: 11px;
  color: var(--cp-muted);
  font-variant-numeric: tabular-nums;
  padding-top: 1px;
}
.cp-item .txt {
  font-size: 12.5px;
  line-height: 1.35;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.cp-empty {
  padding: 24px 12px;
  text-align: center;
  color: var(--cp-muted);
  font-size: 12px;
}

.cp-foot {
  padding: 8px 12px 10px;
  border-top: 1px solid var(--cp-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  color: var(--cp-muted);
  font-size: 11px;
}
.cp-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--cp-border);
  font-weight: 600;
}
.cp-badge.pro {
  border-color: color-mix(in srgb, var(--cp-accent) 50%, var(--cp-border));
  color: var(--cp-accent);
}

/* Export modal */
.cp-modal-backdrop {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  background: rgba(8, 10, 14, .42);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.cp-modal-backdrop.open { display: flex; }

.cp-modal {
  width: min(720px, 100%);
  max-height: min(84vh, 820px);
  background: var(--cp-bg);
  border: 1px solid var(--cp-border);
  border-radius: 18px;
  box-shadow: var(--cp-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.cp-modal-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--cp-border);
}
.cp-modal-head h2 {
  margin: 0;
  flex: 1;
  font-size: 15px;
  font-weight: 700;
}
.cp-modal-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--cp-border);
  background: var(--cp-bg-soft);
}
.cp-modal-body {
  flex: 1;
  overflow: auto;
  padding: 8px 12px 16px;
}
.cp-pair {
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
}
.cp-pair:hover { background: var(--cp-bg-soft); }
.cp-pair input { margin-top: 4px; accent-color: var(--cp-accent); }
.cp-pair .meta {
  font-size: 11px;
  color: var(--cp-muted);
  margin-bottom: 4px;
  font-weight: 600;
}
.cp-pair .q, .cp-pair .a {
  font-size: 12.5px;
  line-height: 1.4;
  white-space: pre-wrap;
  word-break: break-word;
}
.cp-pair .a {
  margin-top: 6px;
  color: var(--cp-muted);
  max-height: 4.2em;
  overflow: hidden;
}
.cp-modal-foot {
  padding: 12px 16px;
  border-top: 1px solid var(--cp-border);
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.cp-modal-foot .spacer { flex: 1; }
.cp-hint {
  font-size: 11px;
  color: var(--cp-muted);
}
.cp-lock {
  font-size: 11px;
  color: var(--cp-danger);
}
`;

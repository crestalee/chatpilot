import type { ChatMessage } from '../adapters';
import {
  buildDocumentShell,
  buildTurnsHtml,
} from './export-clean';
import { downloadTextFile, safeFilename } from './export-md';

/**
 * Clean PDF = open a white-print HTML view and invoke the browser print dialog.
 * Uses a Blob URL (not window.open+document.write) so popup blockers / noopener
 * do not break the flow inside extension content scripts.
 */
export function openPrintView(title: string, messages: ChatMessage[], platform: string) {
  const bodyHtml = buildTurnsHtml(messages);
  const doc = buildDocumentShell({
    title,
    platform,
    bodyHtml,
    kind: 'print',
  });

  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  // Avoid "noopener" in windowFeatures — it makes open() return null.
  const w = window.open(url, '_blank');
  if (!w) {
    // Fallback: download printable HTML the user can open & Cmd/Ctrl+P
    downloadTextFile(`${safeFilename(title)}-打印版.html`, doc, 'text/html;charset=utf-8');
    window.alert('弹窗被拦截。已下载「打印版 HTML」，打开后按 ⌘/Ctrl + P 即可存为 PDF。');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  // Keep blob alive until print UI settles
  window.setTimeout(() => URL.revokeObjectURL(url), 120000);
}

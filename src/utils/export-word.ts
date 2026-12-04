import type { ChatMessage } from '../adapters';
import {
  buildDocumentShell,
  buildTurnsHtml,
} from './export-clean';
import { downloadBlob, safeFilename } from './export-md';

/** Word-compatible HTML package (.doc) — clean semantic markup, no host-page chrome. */
export function exportWordDoc(title: string, messages: ChatMessage[], platform: string) {
  const bodyHtml = buildTurnsHtml(messages);
  const html = buildDocumentShell({
    title,
    platform,
    bodyHtml,
    kind: 'word',
  });

  const name = `${safeFilename(title)}.doc`;
  // UTF-8 BOM helps Word on Windows detect encoding
  const blob = new Blob([`\ufeff${html}`], {
    type: 'application/msword;charset=utf-8',
  });
  downloadBlob(name, blob);
}

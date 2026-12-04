import type { ChatMessage } from '../adapters';
import { messageBodyMarkdown, roleLabel } from './export-clean';

export function messageToMarkdown(msg: ChatMessage): string {
  return messageBodyMarkdown(msg);
}

export function buildMarkdownDocument(
  title: string,
  messages: ChatMessage[],
  platform: string,
): string {
  const lines: string[] = [
    `# ${title}`,
    '',
    `> 导出自 ${platform} · ChatPilot`,
    '',
  ];

  let q = 0;
  for (const msg of messages) {
    if (msg.role === 'user') q += 1;
    const heading =
      msg.role === 'user' ? `## ${q}. ${roleLabel('user')}` : `### ${roleLabel('assistant')}`;
    lines.push(heading, '', messageBodyMarkdown(msg), '');
  }

  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

export function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.documentElement.appendChild(a);
  a.click();
  a.remove();
  // Delay revoke so Safari/Chrome finish the download handshake
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.documentElement.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeFilename(title: string): string {
  return (
    title
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'chatpilot-export'
  );
}

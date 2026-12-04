import { resolveAdapter, type ChatMessage, type PlatformAdapter } from '../adapters';
import { debounce } from '../utils/debounce';
import { MessageVault } from '../utils/harvest';
import { getLicense, onLicenseChange } from '../utils/license';
import { OutlineUI } from './outline';

const HOST_FLAG = 'data-chatpilot-mounted';

function fingerprint(messages: ChatMessage[]): string {
  return messages.map((m) => `${m.id}:${m.role}:${m.text.length}`).join('|');
}

async function boot() {
  if (document.documentElement.getAttribute(HOST_FLAG) === '1') return;

  const adapter = resolveAdapter();
  if (!adapter) return;

  document.documentElement.setAttribute(HOST_FLAG, '1');

  const ui = new OutlineUI();
  ui.setLicense(await getLicense());

  const vault = new MessageVault();
  let lastFp = '';
  let currentAdapter: PlatformAdapter = adapter;

  const refresh = () => {
    const next = resolveAdapter() || currentAdapter;
    currentAdapter = next;
    const live = next.extractMessages();
    // Accumulate across virtualized mounts as the user scrolls
    const messages = vault.ingest(live);
    const fp = fingerprint(messages) + '::' + next.getTitle();
    if (fp === lastFp) return;
    lastFp = fp;
    ui.update(next, messages);
  };

  const debouncedRefresh = debounce(refresh, 280);

  refresh();
  const bootTimers = [300, 800, 1600, 3200].map((ms) => window.setTimeout(refresh, ms));
  const stopObserve = currentAdapter.observe(debouncedRefresh);

  const stopLicense = onLicenseChange((state) => ui.setLicense(state));

  const hostWatcher = new MutationObserver(() => {
    if (!document.getElementById('chatpilot-root')) {
      document.documentElement.removeAttribute(HOST_FLAG);
      bootTimers.forEach((t) => clearTimeout(t));
      stopObserve();
      stopLicense();
      hostWatcher.disconnect();
      void boot();
    }
  });
  hostWatcher.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
  });
}

void boot();

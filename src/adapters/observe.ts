/**
 * Shared SPA/DOM observation: body-level MutationObserver + history hooks + URL poll.
 * Never bind to React-owned child nodes that get destroyed on navigation.
 */
export function observeDomAndRoute(onUpdate: () => void): () => void {
  let lastUrl = location.href;

  const emitIfUrlChanged = () => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      onUpdate();
      return true;
    }
    return false;
  };

  const onAnyMutation = () => {
    emitIfUrlChanged();
    onUpdate();
  };

  const target = document.body || document.documentElement;
  const mo = new MutationObserver(onAnyMutation);
  mo.observe(target, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  // If body appears later (rare), rebind
  let bodyMo: MutationObserver | null = null;
  if (!document.body) {
    bodyMo = new MutationObserver(() => {
      if (document.body) {
        bodyMo?.disconnect();
        bodyMo = null;
        mo.disconnect();
        mo.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
        onUpdate();
      }
    });
    bodyMo.observe(document.documentElement, { childList: true });
  }

  const onPop = () => onUpdate();
  window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', onPop);

  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);
  history.pushState = function (...args) {
    origPush(...args);
    emitIfUrlChanged();
    onUpdate();
  };
  history.replaceState = function (...args) {
    origReplace(...args);
    emitIfUrlChanged();
    onUpdate();
  };

  // Lightweight URL poll — covers side-nav chat switches that bypass history patches
  const urlPoll = window.setInterval(() => {
    if (emitIfUrlChanged()) return;
  }, 800);

  // Periodic rescan — covers delayed hydration / streaming without relying solely on MO
  const rescanPoll = window.setInterval(() => onUpdate(), 2000);

  // Initial delayed rescans for first paint / async transcript mount
  const t1 = window.setTimeout(onUpdate, 400);
  const t2 = window.setTimeout(onUpdate, 1200);
  const t3 = window.setTimeout(onUpdate, 3000);

  return () => {
    mo.disconnect();
    bodyMo?.disconnect();
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('hashchange', onPop);
    history.pushState = origPush;
    history.replaceState = origReplace;
    clearInterval(urlPoll);
    clearInterval(rescanPoll);
    clearTimeout(t1);
    clearTimeout(t2);
    clearTimeout(t3);
  };
}

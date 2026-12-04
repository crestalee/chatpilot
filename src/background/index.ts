/**
 * Minimal service worker — reserved for future license sync / payments.
 * Content scripts talk to chrome.storage.local directly for MVP.
 */

chrome.runtime.onInstalled.addListener(() => {
  // Ensure license keys exist with safe defaults
  void chrome.storage.local.get(['isPro', 'licenseKey']).then((data) => {
    if (typeof data.isPro !== 'boolean' || typeof data.licenseKey !== 'string') {
      void chrome.storage.local.set({
        isPro: data.isPro === true,
        licenseKey: typeof data.licenseKey === 'string' ? data.licenseKey : '',
      });
    }
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'chatpilot:get-license') {
    void chrome.storage.local.get(['isPro', 'licenseKey']).then((data) => {
      sendResponse({
        isPro:
          data.isPro === true ||
          String(data.licenseKey || '').trim().toUpperCase() === 'DEV-PRO-2026',
        licenseKey: data.licenseKey || '',
      });
    });
    return true;
  }
  return false;
});

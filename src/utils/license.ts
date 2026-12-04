export const DEV_PRO_KEY = 'DEV-PRO-2026';

export interface LicenseState {
  isPro: boolean;
  licenseKey: string;
}

const STORAGE_KEYS = {
  isPro: 'isPro',
  licenseKey: 'licenseKey',
} as const;

export async function getLicense(): Promise<LicenseState> {
  const data = await chrome.storage.local.get([STORAGE_KEYS.isPro, STORAGE_KEYS.licenseKey]);
  const licenseKey = typeof data.licenseKey === 'string' ? data.licenseKey : '';
  const isPro =
    data.isPro === true || licenseKey.trim().toUpperCase() === DEV_PRO_KEY;
  return { isPro, licenseKey };
}

export async function setLicenseKey(licenseKey: string): Promise<LicenseState> {
  const trimmed = licenseKey.trim();
  const isPro = trimmed.toUpperCase() === DEV_PRO_KEY;
  await chrome.storage.local.set({
    [STORAGE_KEYS.licenseKey]: trimmed,
    [STORAGE_KEYS.isPro]: isPro,
  });
  return { isPro, licenseKey: trimmed };
}

export async function clearLicense(): Promise<LicenseState> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.licenseKey]: '',
    [STORAGE_KEYS.isPro]: false,
  });
  return { isPro: false, licenseKey: '' };
}

export function onLicenseChange(cb: (state: LicenseState) => void): () => void {
  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: string,
  ) => {
    if (area !== 'local') return;
    if (!(STORAGE_KEYS.isPro in changes) && !(STORAGE_KEYS.licenseKey in changes)) return;
    void getLicense().then(cb);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

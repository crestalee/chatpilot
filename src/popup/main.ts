import { clearLicense, getLicense, setLicenseKey, type LicenseState } from '../utils/license';

const planBadge = document.getElementById('plan-badge') as HTMLElement;
const planHelp = document.getElementById('plan-help') as HTMLElement;
const keyInput = document.getElementById('license-key') as HTMLInputElement;
const statusEl = document.getElementById('status') as HTMLElement;
const btnSave = document.getElementById('btn-save') as HTMLButtonElement;
const btnClear = document.getElementById('btn-clear') as HTMLButtonElement;

function render(state: LicenseState) {
  planBadge.textContent = state.isPro ? 'PRO' : 'FREE';
  planBadge.classList.toggle('pro', state.isPro);
  keyInput.value = state.licenseKey;
  planHelp.textContent = state.isPro
    ? 'Pro 已启用：可在已支持的 AI 聊天站勾选导出，并使用 Clean PDF / Word。'
    : '支持 ChatGPT、Claude、Gemini、DeepSeek、Kimi、豆包、通义等主流站。Free 含目录与 Markdown；Pro 解锁勾选导出、PDF、Word。';
}

function flash(msg: string) {
  statusEl.textContent = msg;
  window.setTimeout(() => {
    if (statusEl.textContent === msg) statusEl.textContent = '';
  }, 2200);
}

async function init() {
  render(await getLicense());
}

btnSave.addEventListener('click', async () => {
  const state = await setLicenseKey(keyInput.value);
  render(state);
  flash(state.isPro ? 'Pro unlocked locally.' : 'Saved. Key not recognized — still Free.');
});

btnClear.addEventListener('click', async () => {
  const state = await clearLicense();
  render(state);
  flash('License cleared.');
});

keyInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') btnSave.click();
});

void init();

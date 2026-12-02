import { DEFAULT_GAS_WEB_APP_URL, STORAGE_KEYS } from '../config/constants';

export function getEnvGasUrl() {
  return String(import.meta.env.VITE_GAS_WEB_APP_URL || DEFAULT_GAS_WEB_APP_URL || '').trim();
}

export function getGasUrl() {
  const runtimeUrl = localStorage.getItem(STORAGE_KEYS.GAS_URL) || '';
  return String(runtimeUrl || getEnvGasUrl()).trim();
}

export function setGasUrl(url) {
  const clean = String(url || '').trim();
  if (!clean) {
    localStorage.removeItem(STORAGE_KEYS.GAS_URL);
  } else {
    localStorage.setItem(STORAGE_KEYS.GAS_URL, clean);
  }
}

export function getBackendMode() {
  if (typeof window !== 'undefined' && window.google?.script?.run) {
    return 'gas-iframe';
  }
  if (getGasUrl()) {
    return 'gas-webapp';
  }
  return 'unconfigured';
}

export const gasClient = {
  async call(action, args = []) {
    const mode = getBackendMode();

    if (mode === 'gas-iframe') {
      return new Promise((resolve, reject) => {
        window.google.script.run
          .withSuccessHandler((res) => {
            if (res && res.error) reject(new Error(res.error));
            else resolve(res);
          })
          .withFailureHandler((err) => reject(new Error(err?.message || 'Gagal memanggil Apps Script.')))
          .dispatchApi_(action, args);
      });
    }

    if (mode === 'gas-webapp') {
      const endpoint = getGasUrl();
      // text/plain menghindarkan browser dari CORS OPTIONS preflight yang tidak didukung GAS Web App
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, args })
      });
      let result = {};
      try {
        result = await response.json();
      } catch {
        throw new Error('Respons server Google Apps Script tidak dapat dibaca.');
      }
      if (!response.ok || result.error) {
        throw new Error(result.error || `Server merespons status ${response.status}.`);
      }
      return result;
    }

    throw new Error(
      'Backend Google Apps Script belum terhubung. Atur VITE_GAS_WEB_APP_URL pada .env atau masukkan URL Web App GAS melalui halaman Admin.'
    );
  }
};

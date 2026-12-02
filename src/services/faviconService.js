import { getFaviconCandidates } from './driveUrlUtils';
import { initials } from './apiService';

let latestSyncToken = 0;

function escapeXml(str) {
  return String(str || '').replace(/[<>&'"]/g, (ch) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  }[ch]));
}

export function buildInitialsFaviconDataUrl(appName) {
  const text = escapeXml(initials(appName || 'KL'));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2BB673"/><stop offset="100%" stop-color="#0E8A8D"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><text x="32" y="40" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${text.length > 1 ? 24 : 28}" font-weight="800" fill="#ffffff">${text}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function applyFaviconHref(href) {
  if (typeof document === 'undefined' || !document.head || !href) return;
  document
    .querySelectorAll('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')
    .forEach((node) => node.remove());

  const isSvg = href.startsWith('data:image/svg+xml');
  ['icon', 'shortcut icon', 'apple-touch-icon'].forEach((rel) => {
    const link = document.createElement('link');
    link.rel = rel;
    if (rel === 'icon') link.id = 'app-favicon';
    if (isSvg && rel !== 'apple-touch-icon') link.type = 'image/svg+xml';
    link.referrerPolicy = 'no-referrer';
    link.href = href;
    document.head.appendChild(link);
  });
}

function probeImage(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(false);
      return;
    }
    if (url.startsWith('data:')) {
      resolve(true);
      return;
    }
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      resolve(false);
    }, 6000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

export async function syncAppBranding(app) {
  if (typeof document === 'undefined') return;
  const syncId = ++latestSyncToken;

  const titleParts = [app?.name, app?.schoolName].map((s) => String(s || '').trim()).filter(Boolean);
  if (titleParts.length) {
    document.title = titleParts.join(' — ');
  }

  const fallback = buildInitialsFaviconDataUrl(app?.name || 'KL');
  const candidates = getFaviconCandidates(app);
  if (!candidates.length) {
    applyFaviconHref(fallback);
    return;
  }

  for (const url of candidates) {
    const ok = await probeImage(url);
    if (syncId !== latestSyncToken) return;
    if (ok) {
      applyFaviconHref(url);
      return;
    }
  }

  if (syncId === latestSyncToken) {
    applyFaviconHref(fallback);
  }
}

import { LEGACY_COLORS } from '../config/palette';

export function normalizeHexColor(value, fallback = '#0E8A8D') {
  const source = String(value || '').trim();
  if (LEGACY_COLORS[source.toLowerCase()]) {
    return LEGACY_COLORS[source.toLowerCase()];
  }
  const raw = source.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw.split('').map((ch) => ch + ch).join('').toUpperCase()}`;
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) {
    return `#${raw.toUpperCase()}`;
  }
  return fallback ? normalizeHexColor(fallback, '#0E8A8D') : '#0E8A8D';
}

export function hexToRgb(value) {
  const hex = normalizeHexColor(value).slice(1);
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
}

export function rgbToHex(r, g, b) {
  const clamp = (num) => Math.min(255, Math.max(0, Math.round(Number(num) || 0)));
  return `#${[r, g, b].map((n) => clamp(n).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function rgbToCmyk(r, g, b) {
  const red = Math.min(255, Math.max(0, Number(r) || 0)) / 255;
  const green = Math.min(255, Math.max(0, Number(g) || 0)) / 255;
  const blue = Math.min(255, Math.max(0, Number(b) || 0)) / 255;
  const k = 1 - Math.max(red, green, blue);
  if (k >= 0.9999) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round(((1 - red - k) / (1 - k)) * 100),
    m: Math.round(((1 - green - k) / (1 - k)) * 100),
    y: Math.round(((1 - blue - k) / (1 - k)) * 100),
    k: Math.round(k * 100)
  };
}

export function cmykToRgb(c, m, y, k) {
  const cyan = Math.min(100, Math.max(0, Number(c) || 0)) / 100;
  const magenta = Math.min(100, Math.max(0, Number(m) || 0)) / 100;
  const yellow = Math.min(100, Math.max(0, Number(y) || 0)) / 100;
  const black = Math.min(100, Math.max(0, Number(k) || 0)) / 100;
  return {
    r: Math.round(255 * (1 - cyan) * (1 - black)),
    g: Math.round(255 * (1 - magenta) * (1 - black)),
    b: Math.round(255 * (1 - yellow) * (1 - black))
  };
}

export function colorSoft(value, alpha = 0.12) {
  const rgb = hexToRgb(value);
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function colorGradient(value) {
  const base = normalizeHexColor(value);
  const rgb = hexToRgb(base);
  const darken = rgbToHex(rgb.r - 36, rgb.g - 36, rgb.b - 24);
  const lighten = rgbToHex(rgb.r + 36, rgb.g + 36, rgb.b + 42);
  return `linear-gradient(135deg, ${darken} 0%, ${base} 52%, ${lighten} 100%)`;
}

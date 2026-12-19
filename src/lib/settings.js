// إعدادات التطبيق (محفوظة على الجهاز): السمة، حجم الخط، التحديث التلقائي
import { setBarsTheme } from './native.js';

const KEY = 'alamati-lite.settings.v1';
export const DEFAULTS = { theme: 'auto', fontScale: 1, autoRefresh: true, failAlert: true };
export const THEMES = ['auto', 'light', 'dark'];
export const FONT_SCALES = [0.9, 1, 1.15];
export const BG = { light: '#F4F9FF', dark: '#0D1524' };

function sanitize(o) {
  const s = { ...DEFAULTS };
  if (o && THEMES.includes(o.theme)) s.theme = o.theme;
  if (o && FONT_SCALES.includes(o.fontScale)) s.fontScale = o.fontScale;
  if (o && typeof o.autoRefresh === 'boolean') s.autoRefresh = o.autoRefresh;
  if (o && typeof o.failAlert === 'boolean') s.failAlert = o.failAlert;
  return s;
}

export function loadSettings() {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export function resolveTheme(theme) {
  if (theme === 'dark' || theme === 'light') return theme;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

// يطبّق السمة وحجم الخط فوراً (يُستدعى قبل أول رسم لتفادي وميض اللون)
export function applySettings(s) {
  const theme = resolveTheme(s.theme);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.setProperty('--fs', String(s.fontScale));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', BG[theme]);
  setBarsTheme(theme);
  return theme;
}

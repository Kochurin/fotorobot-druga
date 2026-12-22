// Telegram Mini App: подключаем скрипт Telegram, только если страницу открыл Telegram.
import { CFG } from './config.js';

const inTg = /tgWebAppData=/.test(location.hash);
export let app = null;

export async function initTelegram() {
  if (!inTg) return null;
  await new Promise((ok) => {
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.onload = ok; s.onerror = ok; setTimeout(ok, 4000);
    document.head.append(s);
  });
  app = window.Telegram?.WebApp || null;
  if (app) {
    app.ready(); app.expand();
    try { app.setHeaderColor('#ffd21f'); app.setBackgroundColor('#ffd21f'); } catch { /* старый клиент */ }
  }
  return app;
}
export const initData = () => app?.initData || '';
export const online = () => !!(CFG.api && initData());
export function startRid() {
  const v = app?.initDataUnsafe?.start_param || new URLSearchParams(location.search).get('z') || '';
  return /^z?[a-z2-7]{10}$/.test(v) ? v.slice(-10) : '';
}
export function haptic(kind) { try { if (app?.isVersionAtLeast('6.1')) kind === 'ok' ? app.HapticFeedback.notificationOccurred('success') : app.HapticFeedback.impactOccurred('light'); } catch { /* не поддержано */ } }
export function openTg(url) { if (app?.openTelegramLink) app.openTelegramLink(url); else open(url, '_blank', 'noopener'); }

export async function call(path, body) {
  const r = await fetch(CFG.api + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `tma ${initData()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'server'), { code: d.error || 'server' });
  return d;
}

// Ссылки. Всё после «#» браузер на сервер не отправляет.
//   #p=<номер>.<имя>                       просьба
//   #o=<номер>.<лицо>.<кто>.<кому>         ответ
//   #v=<номер>.<имя>.<лицо>.<кто>...       перенос папки в другой браузер
import { b32, unb32 } from './b32.js';
import { pack, unpack } from './face.js';

export const NAME_MAX = 20;
export const ALBUM_MAX = 30;
const RID = /^[a-z2-7]{10}$/;

// Мат в подписи не показываем (тот же список в bot/core.py).
const BAD = /ху[йяюеё]|пизд|бля[дт]|(?<!\p{L})бля(?!\p{L})|(?<!\p{L})(?:за|вы|на|по|отъ|разъ|долбо|у)?[её]б[аоу]|(?<!\p{L})сук[аи](?!\p{L})|пид[оа]р|муд[аи]к|залуп|гандон/iu;

export function cleanName(raw) {
  const s = String(raw ?? '').normalize('NFC')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/(\P{M})(\p{M}{2})\p{M}+/gu, '$1$2')
    .replace(/(https?:\/\/|www\.|t\.me\/)\S*/gi, ' ')
    .replace(/\b[\w-]+\.(ru|com|org|net|me|рф|io|su)\b\S*/gi, ' ')
    .replace(/[<>@]/g, '')
    .replace(/\s+/g, ' ').trim();
  const out = [...s].slice(0, NAME_MAX).join('').trim();
  return BAD.test(out) ? '' : out;
}

const encName = (s) => { const v = cleanName(s); return v ? b32(new TextEncoder().encode(v)) : '0'; };
function decName(s) {
  if (s === '0') return '';
  const b = unb32(s || '!');
  if (!b) return null;
  try { return cleanName(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch { return null; }
}

export function newRid() { return b32(crypto.getRandomValues(new Uint8Array(7))).slice(0, 10); }
export const isRid = (s) => RID.test(s || '');

export const askLink = (base, rid, name) => `${base}#p=${rid}.${encName(name)}`;
export const replyLink = (base, rid, face, from, to) => `${base}#o=${rid}.${pack(face)}.${encName(from)}.${encName(to)}`;
export const albumLink = (base, rid, name, items) => `${base}#v=${rid}.${encName(name)}${items.slice(0, ALBUM_MAX).map((v) => `.${pack(v.face)}.${encName(v.from)}`).join('')}`;

export function parseHash(hash) {
  const m = /^#?([pov])=([a-z0-9.]+)$/i.exec(hash || '');
  if (!m) return null;
  const kind = m[1].toLowerCase();
  const a = m[2].toLowerCase().replace(/\.+$/, '').split('.');
  if (!isRid(a[0])) return null;
  if (kind === 'p') {
    const name = decName(a[1]);
    return a.length === 2 && name !== null ? { kind: 'ask', rid: a[0], name } : null;
  }
  if (kind === 'o') {
    const face = unpack(a[1]), from = decName(a[2]), to = decName(a[3]);
    return a.length === 4 && face && from !== null && to !== null ? { kind: 'reply', rid: a[0], face, from, to } : null;
  }
  const name = decName(a[1]);
  if (name === null || a.length % 2 || a.length > 2 + ALBUM_MAX * 2) return null;
  const items = [];
  for (let i = 2; i < a.length; i += 2) {
    const face = unpack(a[i]), from = decName(a[i + 1]);
    if (!face || from === null) return null;
    items.push({ face, from });
  }
  return { kind: 'album', rid: a[0], name, items };
}

// Достаёт ссылки из любого текста: можно вставить сразу несколько сообщений из чата.
export function parseText(text) {
  return [...String(text).slice(0, 60000).matchAll(/#[pov]=[a-z0-9.]+/gi)].map((m) => parseHash(m[0])).filter(Boolean);
}

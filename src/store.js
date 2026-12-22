// Папка владельца живёт только в этом браузере.
import { pack, unpack } from './face.js';
import { cleanName, isRid, newRid } from './links.js';

const KEY = 'fotorobot-druga:v1';
export const MAX = 60;
export const POSTER_MAX = 9;
const empty = () => ({ name: '', rid: '', rids: [], link: '', by: '', list: [] });

export function restore(raw) {
  const s = empty();
  try {
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return s;
    s.name = cleanName(d.name); s.by = cleanName(d.by);
    s.rids = Array.isArray(d.rids) ? d.rids.filter(isRid).slice(-20) : [];
    s.rid = isRid(d.rid) ? d.rid : '';
    s.link = typeof d.link === 'string' && /^https:\/\/t\.me\//.test(d.link) ? d.link : '';
    for (const v of Array.isArray(d.list) ? d.list.slice(0, MAX) : []) {
      const face = unpack(v?.face);
      if (face) s.list.push({ id: `${v.face}.${cleanName(v.from)}`, face, from: cleanName(v.from), seen: !!v.seen, on: !!v.seen && !!v.on, self: !!v.self, srv: Number.isInteger(v.srv) ? v.srv : 0 });
    }
  } catch { /* битая запись: начинаем с пустой папки */ }
  return s;
}
export const dump = (s) => JSON.stringify({ ...s, list: s.list.map((v) => ({ ...v, id: undefined, face: pack(v.face) })) });

let mem = '';
export function load() { try { return restore(localStorage.getItem(KEY) || mem); } catch { return restore(mem); } }
export function save(s) { mem = dump(s); try { localStorage.setItem(KEY, mem); return true; } catch { return false; } }
export function wipe() { mem = ''; try { localStorage.removeItem(KEY); } catch { /* хранилище закрыто */ } }
export function onOtherTab(fn) { addEventListener('storage', (e) => { if (e.key === KEY) fn(); }); }

export function ensureRid(s) {
  if (!s.rid) { s.rid = newRid(); s.rids = [...s.rids, s.rid].slice(-20); }
  return s;
}
export function rotate(s) { s.rid = ''; s.rids = []; s.link = ''; return ensureRid(s); }
export const isMine = (s, rid) => s.rids.includes(rid);

// 'added' | 'dup' | 'full'
export function add(s, { face, from, seen = false, on = false, self = false, srv = 0 }) {
  const id = `${pack(face)}.${cleanName(from)}`;
  const old = s.list.find((v) => (srv && v.srv === srv) || v.id === id);
  if (old) { if (srv) old.srv = srv; return 'dup'; }
  if (s.list.length >= MAX) return 'full';
  s.list.push({ id, face, from: cleanName(from), seen, on, self, srv });
  return 'added';
}

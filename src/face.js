// Лицо = числа. Здесь: проверка, упаковка в короткую строку, случайная сборка и рисование в SVG.
import { INK, SKINS, HAIRS, HAIR, EYES, BROWS, NOSES, MOUTHS, BEARDS, GLASSES, EARS, MARKS, CATS, geometry, shape_ as shape, line_ as line } from './parts.js';
import { b32, unb32 } from './b32.js';

export const LIM = 4; // подстройка от -4 до 4
const VERSION = 1;
const r1 = (n) => Math.round(n * 10) / 10;
const clamp = (v) => Math.max(-LIM, Math.min(LIM, v));
const HATS = MARKS.reduce((m, x, i) => (x.hat ? m | (1 << i) : m), 0);
const WEAR = MARKS.reduce((m, x, i) => (x.wear ? m | (1 << i) : m), 0);

export const blank = () => ({ p: [[0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [3, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], marks: 0, skin: 1, hair: 1 });
export const clone = (f) => ({ ...f, p: f.p.map((x) => [...x]) });

export function valid(f) {
  return !!f && Array.isArray(f.p) && f.p.length === CATS.length
    && f.p.every((q, i) => Array.isArray(q) && q.length === 4 && q.every(Number.isInteger) && q[0] >= 0 && q[0] < CATS[i].list.length && q.slice(1).every((v) => Math.abs(v) <= LIM))
    && Number.isInteger(f.marks) && f.marks >= 0 && f.marks < 1 << MARKS.length
    && Number.isInteger(f.skin) && f.skin >= 0 && f.skin < SKINS.length && Number.isInteger(f.hair) && f.hair >= 0 && f.hair < HAIRS.length;
}

const crc = (b) => b.reduce((c, x) => { c ^= x; for (let i = 0; i < 8; i++) c = c & 128 ? ((c << 1) ^ 7) & 255 : (c << 1) & 255; return c; }, 0);

// 1 байт версия, 9 × 2 байта деталей, 2 приметы, 2 цвета, 1 контроль = 24 байта = 39 букв base32
export function pack(f) {
  if (!valid(f)) throw new Error('bad face');
  const b = [VERSION];
  for (const [id, s, y, x] of f.p) { const v = (id << 10) | ((s + LIM) * 81 + (y + LIM) * 9 + (x + LIM)); b.push(v >> 8, v & 255); }
  b.push(f.marks >> 8, f.marks & 255, f.skin, f.hair);
  b.push(crc(b));
  return b32(b);
}

export function unpack(str) {
  if (typeof str !== 'string' || str.length !== 39) return null;
  const b = unb32(str);
  if (!b || b.length !== 24 || b[0] !== VERSION || crc([...b.slice(0, 23)]) !== b[23]) return null;
  const p = [];
  for (let i = 0; i < 9; i++) {
    const v = (b[1 + i * 2] << 8) | b[2 + i * 2];
    const a = v & 1023;
    if (a > 728) return null;
    p.push([v >> 10, Math.floor(a / 81) - LIM, (Math.floor(a / 9) % 9) - LIM, (a % 9) - LIM]);
  }
  const f = { p, marks: (b[19] << 8) | b[20], skin: b[21], hair: b[22] };
  return valid(f) ? f : null;
}

export function toggleMark(f, i) {
  const bit = 1 << i;
  let m = f.marks;
  if (m & bit) m &= ~bit;
  else { if (HATS & bit) m &= ~HATS; if (WEAR & bit) m &= ~WEAR; m |= bit; }
  return { ...f, marks: m };
}

export function nudge(f, cat, axis, by) {
  const g = clone(f);
  g.p[cat][axis] = clamp(g.p[cat][axis] + by);
  return g;
}

export function random(rnd = Math.random) {
  const n = (k) => Math.floor(rnd() * k);
  const wob = () => (rnd() < 0.45 ? n(5) - 2 : 0);
  let f = { p: CATS.map((c) => [n(c.list.length), wob(), wob(), wob()]), marks: 0, skin: n(SKINS.length), hair: rnd() < 0.8 ? n(8) : n(HAIRS.length) };
  if (rnd() < 0.6) f.p[6] = [0, 0, 0, 0];
  if (rnd() < 0.6) f.p[7] = [0, 0, 0, 0];
  if (f.p[8][0] === 6) f.p[8][0] = 0;
  for (let i = n(3); i > 0; i--) f = toggleMark(f, n(MARKS.length));
  return f;
}

const g = (cat, inner, tr = '') => `<g data-cat="${cat}"${tr ? ` transform="${tr}"` : ''}>${inner}</g>`;
const about = (cx, cy, sx, sy, dx = 0, dy = 0) => `translate(${r1(cx + dx)} ${r1(cy + dy)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${-cx} ${-cy})`;

// Внутренности SVG. Все строки собираются из наших констант и чисел, текста людей здесь нет.
export function inner(f) {
  const [sh, ha, ey, br, no, mo, be, gl, ea] = f.p;
  const k = SKINS[f.skin], h = HAIRS[f.hair];
  const geo = geometry(sh);
  const eyeX = 35 + ey[3] * 3, eyeY = 194 + ey[2] * 5;
  const noseY = 228 + no[2] * 5, mouthY = 266 + mo[2] * 5 + (geo.d - 305) * 0.22;
  const earY = 200 + ea[2] * 5;
  const c = { g: geo, mouthY, noseY, earY };
  const has = (i) => (f.marks >> i) & 1;
  const hat = f.marks & HATS;

  const pair = (def, args, x, y, sc) => [-1, 1].map((side) => {
    const flip = side > 0 && def[2] !== 'same' ? -1 : 1;
    return `<g transform="translate(${r1(160 + side * x)} ${r1(y)}) scale(${(flip * sc).toFixed(3)} ${sc.toFixed(3)})">${def[1](...args(side))}</g>`;
  }).join('');

  const hw = (geo.a / 77) * (1 + ha[3] * 0.03) * (1 + ha[1] * 0.04);
  const hairTr = about(160, 150, hw, 1 + ha[1] * 0.05, 0, ha[2] * 3);
  const hair = HAIR[ha[0]][1](h);
  const flat = hat ? ' clip-path="url(#hat)"' : '';
  const one = (def, y, q, arg) => g(0, def[1](arg), `translate(160 ${r1(y)}) scale(${((1 + q[1] * 0.1) * (1 + q[3] * 0.08)).toFixed(3)} ${(1 + q[1] * 0.1).toFixed(3)})`);
  const cat = (n, s) => s.replace('data-cat="0"', `data-cat="${n}"`);

  const wearTop = has(14)
    ? shape('M60 390C50 320 84 292 116 286C132 312 188 312 204 286C236 292 270 320 260 390Z', '#8250c4') + line('M136 318v30M184 318v30', 4)
    : shape('M34 390C40 340 84 330 122 322C136 344 184 344 198 322C236 330 280 340 286 390Z', '#fff') + line('M60 352C100 366 220 366 260 352M44 374C100 388 220 388 276 374', 7);
  const hood = has(14) ? shape('M44 390C22 250 50 40 160 40C270 40 298 250 276 390Z', '#6b3fa8') : '';
  const scarf = has(15) ? shape('M96 318C110 304 210 304 224 318C234 334 230 350 218 356C190 366 130 366 102 356C90 350 86 334 96 318Z', '#ffb800') + shape('M186 350L222 344L232 392H192Z', '#ffb800') + line('M116 312v46M140 308v54M164 308v54M188 308v48', 3) : '';

  const eb = EARS[ea[0]], es = 1 + ea[1] * 0.1, ex = geo.b - 4 + ea[3] * 2;
  const ears = [-1, 1].map((s) => `<g transform="translate(${r1(160 + s * ex)} ${earY}) scale(${(-s * es).toFixed(3)} ${es.toFixed(3)})">${eb[1](k)}</g>`).join('');
  const marksOf = (top) => MARKS.map((m, i) => (has(i) && !!m.top === top ? m.f(c) : '')).join('');

  return `<g stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">`
    + (hat ? '<clipPath id="hat"><path d="M-40 118H360V420H-40Z"/></clipPath>' : '')
    + hood
    + g(1, `<g transform="${hairTr}">${hair.b || ''}</g>`).replace('>', `${flat}>`)
    + shape(`M132 270V326C132 346 188 346 188 326V270Z`, k) + wearTop
    + g(8, ears)
    + g(0, shape(geo.path, k) + solidShade(geo, k))
    + marksOf(false)
    + g(6, BEARDS[be[0]][1](geo, mouthY, h, k), about(160, mouthY, (1 + be[1] * 0.05) * (1 + be[3] * 0.05), 1 + be[1] * 0.05, 0, be[2] * 3))
    + cat(5, one(MOUTHS[mo[0]], mouthY, mo, k))
    + g(2, pair(EYES[ey[0]], (s) => [s], eyeX, eyeY, 1 + ey[1] * 0.1))
    + g(3, pair(BROWS[br[0]], (s) => [h, s], 36 + ey[3] * 3 + br[3] * 3, eyeY - 32 + br[2] * 4, 1 + br[1] * 0.1))
    + cat(4, one(NOSES[no[0]], noseY, no, k))
    + g(7, pair(GLASSES[gl[0]], (s) => [eyeX + gl[3] * 2, geo, s], eyeX + gl[3] * 2, eyeY + gl[2] * 4, 1 + gl[1] * 0.06))
    + g(1, `<g transform="${hairTr}">${hair.f || ''}</g>`).replace('>', `${flat}>`)
    + marksOf(true) + scarf + '</g>';
}

// Тень-штриховка по краю лица: общий почерк всех портретов.
function solidShade(geo) {
  let d = '';
  for (let i = 0; i < 6; i++) { const y = 216 + i * 9; const t = (y - 208) / (geo.right[3][1] - 208); const x = geo.b + (geo.c - geo.b) * Math.min(1.1, t); d += `M${r1(160 + x - 7)} ${y}l${-9 - (i % 2) * 5} 5`; }
  return `<path d="${d}" fill="none" stroke-width="2.5" stroke-opacity=".55"/>`;
}

let uid = 0;
export function svg(f, { view = '0 0 320 380', bg = '', w = 0, h = 0 } = {}) {
  const id = `hat${uid++}`;
  const size = w ? ` width="${w}" height="${h}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}"${size} aria-hidden="true">${bg ? `<rect x="-60" y="-60" width="500" height="500" fill="${bg}"/>` : ''}${inner(f).replace('id="hat"', `id="${id}"`).replaceAll('url(#hat)', `url(#${id})`)}</svg>`;
}
